#!/usr/bin/env node
// Header build: stitches parts into dist/header-night.svg and dist/header-day.svg.
// Zero dependencies — Node 18+.
//
//   node build.js                       build for today
//   node build.js --date 2027-04-15     build for another date (handy for testing seasons)
//   node build.js --season fall         force a season
//   node build.js --preview             also write preview.html (every season, both modes)
//   node build.js --preview --watch     rebuild the preview whenever a file changes
//
// How it works
//   1. Work out the context: date → season (seasons.json) → palette, moon phase, planets.
//   2. Walk manifest.json back to front, once for night and once for day. Skip layers
//      whose `modes` / `seasons` don't match; resolve `slot` entries from the season.
//   3. Load each part: .svg parts get {{tokens}} filled in; .js parts are called with
//      (ctx, params) and return SVG text.
//   4. Scope each part: ids become `<instance>__<id>` (refs updated), and every
//      <style> block is pulled out and merged (identical blocks kept once).
//   5. Drop styles and layers into template.svg and write dist/.

import { readFileSync, writeFileSync, existsSync, readdirSync, mkdirSync, watch, realpathSync } from "node:fs";
import { spawn } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { moon as moonPhase, planets as planetPositions } from "./lib/astro.js";
import { skyFrame, skyPosition, MIN_ELONGATION } from "./lib/sky.js";

const ROOT = dirname(fileURLToPath(import.meta.url));
const readJSON = (p) => JSON.parse(readFileSync(join(ROOT, p), "utf8"));

// ---------- CLI ----------
const argv = process.argv.slice(2);
const flag = (name) => argv.includes(`--${name}`);
const opt = (name) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };

class BuildError extends Error {}

// ---------- helpers ----------
export function seededRandom(name) {
  let h = 2166136261;
  for (const c of String(name)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  let s = h >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const xmlEscape = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Local calendar date (y, m, d) in the configured time zone. */
function localDate(date, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" })
    .formatToParts(date).map((p) => [p.type, p.value]));
  return { y: +parts.year, m: +parts.month, d: +parts.day, mmdd: `${parts.month}-${parts.day}`, iso: `${parts.year}-${parts.month}-${parts.day}` };
}

/** The moment we draw the sky for: 10pm local on the build date (UTC offset from the time zone). */
function tonight({ y, m, d }, timeZone) {
  const guess = new Date(Date.UTC(y, m - 1, d, 22));
  const asLocal = new Date(guess.toLocaleString("en-US", { timeZone }));
  const asUTC = new Date(guess.toLocaleString("en-US", { timeZone: "UTC" }));
  return new Date(guess.getTime() + (asUTC - asLocal));
}

const MMDD = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/;

function validateSeasons(cfg) {
  if (!cfg.seasons || typeof cfg.seasons !== "object" || !Object.keys(cfg.seasons).length) throw new BuildError(`seasons.json needs a "seasons" object with at least one season.`);
  for (const [name, s] of Object.entries(cfg.seasons)) {
    if (!MMDD.test(s.from || "")) throw new BuildError(`seasons.json → seasons.${name}.from must be a date like "03-01" (got ${JSON.stringify(s.from)})`);
    if (typeof s.palette !== "string") throw new BuildError(`seasons.json → seasons.${name} needs a "palette" (a file name in palettes/, without .json)`);
  }
  (cfg.overrides || []).forEach((o, i) => {
    const where = `seasons.json → overrides[${i}]`;
    if (o.date && (o.from || o.to)) throw new BuildError(`${where}: use either "date" or "from"/"to", not both`);
    if (!o.date && !o.from) throw new BuildError(`${where}: needs "date" (one day) or "from" (and optionally "to")`);
    for (const k of ["date", "from", "to"]) if (o[k] !== undefined && !MMDD.test(o[k])) throw new BuildError(`${where}.${k} must be a date like "08-12" (got ${JSON.stringify(o[k])})`);
    for (const n of o.seasons || []) if (!cfg.seasons[n]) throw new BuildError(`${where}.seasons: unknown season "${n}". seasons.json has: ${Object.keys(cfg.seasons).join(", ")}`);
  });
}

function pickSeason(cfg, mmdd, forced) {
  const names = Object.keys(cfg.seasons);
  if (forced) {
    if (!cfg.seasons[forced]) throw new BuildError(`Unknown season "${forced}". seasons.json has: ${names.join(", ")}`);
    return forced;
  }
  const sorted = names.sort((a, b) => cfg.seasons[a].from.localeCompare(cfg.seasons[b].from));
  let current = sorted[sorted.length - 1]; // wraps: before the first "from" date, the last season still applies
  for (const n of sorted) if (cfg.seasons[n].from <= mmdd) current = n;
  return current;
}

function applyOverrides(cfg, season, mmdd) {
  const merged = { ...cfg.seasons[season] };
  const hits = [];
  for (const o of cfg.overrides || []) {
    const from = o.date || o.from, to = o.date || o.to || o.from; // validated: from (or date) is always set
    const inRange = from <= to ? mmdd >= from && mmdd <= to : mmdd >= from || mmdd <= to;
    if (inRange && (!o.seasons || o.seasons.includes(season))) {
      const { date, from: _f, to: _t, seasons: _s, note, ...values } = o;
      Object.assign(merged, values);
      hits.push(note || JSON.stringify(values));
    }
  }
  return { config: merged, overrides: hits };
}

// ---------- context ----------
export function makeContext({ date = new Date(), season: forcedSeason } = {}) {
  const manifest = readJSON("manifest.json");
  const seasons = readJSON("seasons.json");
  validateSeasons(seasons);
  validateManifest(manifest, seasons);
  const tz = seasons.timezone || "UTC";
  const local = localDate(date, tz);
  const when = tonight(local, tz);
  const seasonName = pickSeason(seasons, local.mmdd, forcedSeason);
  const { config, overrides } = applyOverrides(seasons, seasonName, local.mmdd);
  const paletteFile = `palettes/${config.palette}.json`;
  if (!existsSync(join(ROOT, paletteFile))) throw new BuildError(`Season "${seasonName}" uses palette "${config.palette}", but ${paletteFile} doesn't exist.`);
  const palettes = readJSON(paletteFile);
  const sky = planetPositions(when);
  const moon = moonPhase(when);
  moon.lon = (sky.sunLon + moon.phaseAngle) % 360;
  sky.frame = skyFrame(moon.lon, sky.sunLon);
  return {
    manifest, date: local, when, timezone: tz,
    season: { name: seasonName, ...config }, overrides,
    palettes,
    moon,
    sky,
    skyline: readJSON("data/skyline.json"),
    width: manifest.width, height: manifest.height,
    text: manifest.text || {},
    random: seededRandom,
  };
}

// ---------- parts ----------
const partCache = new Map();
function partFiles() {
  return readdirSync(join(ROOT, "parts")).filter((f) => /\.(svg|js)$/.test(f));
}
async function loadPart(name) {
  const svg = join(ROOT, "parts", `${name}.svg`), js = join(ROOT, "parts", `${name}.js`);
  const hasSvg = existsSync(svg), hasJs = existsSync(js);
  if (hasSvg && hasJs) throw new BuildError(`Part "${name}" exists as both .svg and .js — keep one.`);
  if (!hasSvg && !hasJs) {
    const available = [...new Set(partFiles().map((f) => f.replace(/\.(svg|js)$/, "")))].sort();
    throw new BuildError(`Part "${name}" not found in parts/. Available: ${available.join(", ")}`);
  }
  const key = name;
  if (!partCache.has(key)) {
    if (hasSvg) partCache.set(key, { kind: "svg", source: readFileSync(svg, "utf8") });
    else {
      const mod = await import(pathToFileURL(js).href);
      if (typeof mod.default !== "function") throw new BuildError(`parts/${name}.js must export a default function (ctx, params) => svgString`);
      partCache.set(key, { kind: "js", fn: mod.default });
    }
  }
  return partCache.get(key);
}

function fillTokens(text, tokens, where) {
  return text.replace(/\{\{\s*([\w.-]+)\s*\}\}/g, (_, path) => {
    let v = tokens;
    for (const key of path.split(".")) v = v == null ? undefined : v[key];
    if (v === undefined || v === null || typeof v === "object") throw new BuildError(`Unknown token {{${path}}} in ${where}`);
    return xmlEscape(v);
  });
}

function scope(svg, prefix) {
  const ids = [...svg.matchAll(/(?<![\w-])id="([^"]+)"/g)].map((m) => m[1]);
  let out = svg;
  for (const id of ids) {
    const esc = id.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    out = out
      .replace(new RegExp(`(?<![\\w-])id="${esc}"`, "g"), `id="${prefix}__${id}"`)
      .replace(new RegExp(`url\\(\\s*(["']?)#${esc}\\1\\s*\\)`, "g"), `url($1#${prefix}__${id}$1)`) // markup and CSS
      .replace(new RegExp(`(\\s(?:xlink:)?href)="#${esc}"`, "g"), `$1="#${prefix}__${id}"`);
  }
  return out;
}

const MODES = ["night", "day"];
function normalizeEntry(e, i) {
  const entry = typeof e === "string" ? { part: e } : { ...e };
  if (!!entry.part === !!entry.slot) throw new BuildError(`manifest.json layers[${i}]: each entry needs exactly one of "part" or "slot" (got ${JSON.stringify(e)})`);
  return entry;
}

function validateManifest(manifest, seasons) {
  if (!Array.isArray(manifest.layers)) throw new BuildError(`manifest.json needs a "layers" array`);
  for (const k of ["width", "height"]) if (!(manifest[k] > 0)) throw new BuildError(`manifest.json needs a positive "${k}"`);
  manifest.layers.forEach((e, i) => {
    const entry = normalizeEntry(e, i), where = `manifest.json layers[${i}]`;
    for (const key of Object.keys(entry)) if (!["part", "slot", "modes", "seasons", "params"].includes(key)) throw new BuildError(`${where}: unknown key "${key}" (allowed: part, slot, modes, seasons, params)`);
    for (const m of entry.modes || []) if (!MODES.includes(m)) throw new BuildError(`${where}.modes: "${m}" isn't a mode. Use "night" and/or "day".`);
    for (const n of entry.seasons || []) if (!seasons.seasons[n]) throw new BuildError(`${where}.seasons: unknown season "${n}". seasons.json has: ${Object.keys(seasons.seasons).join(", ")}`);
    if (entry.params && (typeof entry.params !== "object" || Array.isArray(entry.params))) throw new BuildError(`${where}.params must be an object`);
  });
}

export async function buildSvg(ctx, mode) {
  const palette = ctx.palettes[mode];
  if (!palette) throw new BuildError(`Palette "${ctx.season.palette}" has no "${mode}" section.`);
  const c = { ...ctx, mode, palette };
  const tokens = { palette, season: c.season, text: c.text, mode, width: c.width, height: c.height, date: c.date.iso };
  const styles = [], layers = [], used = new Map();

  const entries = c.manifest.layers.map(normalizeEntry);
  for (const entry of entries) {
    if (entry.modes && !entry.modes.includes(mode)) continue;
    if (entry.seasons && !entry.seasons.includes(c.season.name)) continue;
    let names = entry.part ? [entry.part] : c.season[entry.slot];
    if (!names) continue; // empty slot
    if (!Array.isArray(names)) names = [names];
    for (const name of names) {
      const part = await loadPart(name);
      const params = entry.params || {};
      const base = [name, ...Object.values(params)].join("-").replace(/[^\w-]/g, "");
      const n = (used.get(base) || 0) + 1;
      used.set(base, n);
      const instance = n > 1 ? `${base}${n}` : base;
      let svg;
      try {
        svg = part.kind === "svg" ? fillTokens(part.source, tokens, `parts/${name}.svg`) : await part.fn(c, params);
      } catch (err) {
        if (err instanceof BuildError) throw err;
        throw new BuildError(`parts/${name}.js failed: ${err.stack || err.message}`);
      }
      if (typeof svg !== "string") throw new BuildError(`parts/${name}.js returned ${typeof svg}, expected an SVG string`);
      svg = scope(svg.trim(), instance); // ids and their references, including url(#id) inside <style>
      svg = svg.replace(/<style\b[^>]*>([\s\S]*?)<\/style>/g, (_, css) => { styles.push(css.trim()); return ""; });
      layers.push(`<!-- ${instance} -->\n${svg.trim()}`);
    }
  }

  const template = readFileSync(join(ROOT, "template.svg"), "utf8");
  const label = `${c.text.title || ""}. ${c.text.subtitle || ""} (${c.season.name}, ${mode})`;
  // Fill the template in one pass with a function, so "$" in any inserted text stays literal
  // and nothing inserted (part output, title text) is ever treated as a placeholder.
  const fill = { styles: [...new Set(styles)].join("\n"), layers: layers.join("\n"), width: String(c.width), height: String(c.height), label: xmlEscape(label) };
  return template.replace(/\{\{(styles|layers|width|height|label)\}\}/g, (_, key) => fill[key]);
}

// ---------- preview ----------
async function writePreview(ctx) {
  const b64 = (s) => Buffer.from(s).toString("base64");
  const img = (svg, alt) => `<figure><img src="data:image/svg+xml;base64,${b64(svg)}" alt="${xmlEscape(alt)}"><figcaption>${xmlEscape(alt)}</figcaption></figure>`;
  const seasons = readJSON("seasons.json");
  let rows = "";
  for (const s of Object.keys(seasons.seasons)) {
    const sc = makeContext({ date: ctx.dateObj, season: s });
    rows += `<section><h2>${s}${s === ctx.season.name ? " · current" : ""}</h2><div class="pair">${img(await buildSvg(sc, "night"), `${s} night`)}${img(await buildSvg(sc, "day"), `${s} day`)}</div></section>`;
  }
  // a lunar month, to show the moon's phase, halo and position changing
  let moons = "";
  const start = new Date(ctx.dateObj);
  for (let i = 0; i < 30; i += 4) {
    const d = new Date(start.getTime() + i * 86400000);
    const mc = makeContext({ date: d, season: ctx.season.name });
    moons += img(await buildSvg(mc, "night"), `${mc.date.iso} · ${mc.moon.name} (${Math.round(mc.moon.illumination * 100)}%)`);
  }
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Header preview</title><style>
:root { color-scheme: light dark; } body { margin: 0; padding: 28px; font: 15px/1.45 system-ui, sans-serif; background: #f4f4f6; color: #1d1d22; }
@media (prefers-color-scheme: dark) { body { background: #0d1117; color: #e6edf3; } }
h1 { font-size: 20px; margin: 0 0 4px; } h2 { font-size: 15px; margin: 26px 0 8px; text-transform: capitalize; } p { margin: 0; opacity: .75; }
.pair { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; } .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
@media (max-width: 900px) { .pair, .grid { grid-template-columns: 1fr; } }
figure { margin: 0; } img { width: 100%; height: auto; display: block; } figcaption { font-size: 12px; opacity: .6; margin-top: 4px; }
</style></head><body>
<h1>Header preview · ${ctx.date.iso}</h1>
<p>Current season: ${ctx.season.name}. Tonight: ${ctx.moon.name} (${Math.round(ctx.moon.illumination * 100)}% lit), sky drawn as at ${ctx.sky.frame.label}. Planets up then: ${visiblePlanets(ctx).join(", ") || "none"}.${ctx.overrides.length ? " Override: " + ctx.overrides.join("; ") : ""}</p>
${rows}
<h2>The next month of moons (${ctx.season.name}, night)</h2><div class="grid">${moons}</div>
</body></html>`;
  writeFileSync(join(ROOT, "preview.html"), html);
}

export function visiblePlanets(ctx) {
  return ctx.sky.planets.filter((p) => p.elongation >= MIN_ELONGATION[p.name] && skyPosition(p.lon, ctx.sky)).map((p) => p.name);
}

// ---------- main ----------
async function run() {
  const dateObj = opt("date") ? new Date(`${opt("date")}T12:00:00Z`) : new Date();
  if (isNaN(dateObj)) throw new BuildError(`--date must look like 2027-04-15 (got "${opt("date")}")`);
  const ctx = { ...makeContext({ date: dateObj, season: opt("season") }), dateObj };
  mkdirSync(join(ROOT, "dist"), { recursive: true });
  for (const mode of ["night", "day"]) {
    const svg = await buildSvg(ctx, mode);
    writeFileSync(join(ROOT, "dist", `header-${mode}.svg`), svg);
  }
  console.log(`${ctx.date.iso} · ${ctx.season.name} (palette ${ctx.season.palette}) · ${ctx.moon.name} ${Math.round(ctx.moon.illumination * 100)}% · sky at ${ctx.sky.frame.label} · planets: ${visiblePlanets(ctx).join(", ") || "none"}${ctx.overrides.length ? " · override: " + ctx.overrides.join("; ") : ""}`);
  if (flag("preview")) { await writePreview(ctx); console.log("wrote preview.html"); }
}

function isMainModule() {
  const self = realpathSync(fileURLToPath(import.meta.url)), arg = process.argv[1];
  if (!arg) return false;
  for (const candidate of [arg, `${arg}.js`]) {
    try { if (realpathSync(resolve(candidate)) === self) return true; } catch { /* not that one */ }
  }
  return false;
}
const isMain = isMainModule();
if (isMain) {
  const go = async () => {
    try { await run(); }
    catch (err) {
      console.error(`\n✖ ${err instanceof BuildError ? err.message : err.stack}\n`);
      process.exit(1);
    }
  };
  if (!flag("watch")) await go();
  else {
    // Each rebuild runs in a fresh Node process, so edits to lib/ and parts/ always load
    // and nothing piles up in memory. Directories are watched (not single files), so
    // editors that save by replacing the file keep triggering rebuilds.
    const args = [fileURLToPath(import.meta.url), ...argv.filter((a) => a !== "--watch")];
    let timer, child;
    const rebuild = () => {
      if (child) child.kill();
      child = spawn(process.execPath, args, { stdio: "inherit" });
      child.on("exit", () => { child = undefined; });
    };
    const ROOT_FILES = new Set(["manifest.json", "seasons.json", "template.svg"]);
    const schedule = () => { clearTimeout(timer); timer = setTimeout(rebuild, 150); };
    rebuild();
    console.log("watching for changes…");
    for (const dir of ["parts", "palettes", "data", "lib"]) watch(join(ROOT, dir), schedule);
    watch(ROOT, (_, file) => { if (file && ROOT_FILES.has(String(file))) schedule(); }); // ignores dist/ and preview.html
  }
}
