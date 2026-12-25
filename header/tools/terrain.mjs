#!/usr/bin/env node
// Skyline generator: writes data/skyline.json, the hill outlines the build reads.
//
//   node tools/terrain.mjs                 → uses data/terrain.json, writes data/skyline.json
//   node tools/terrain.mjs --style ridged --seed 3 --scale 1.2 --out x.json   (overrides)
//
// Styles
//   rolling  – long, soft undulations; detail fades fast at small scales
//   ridged   – crisp crests and broad valleys (ridged noise), restrained height
//   massifs  – a handful of broad, uneven mountains with gentle texture
//   minimal  – clean, smooth curves through a few points; flat-illustration look
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const args = Object.fromEntries(process.argv.slice(2).reduce((a, v, i, all) => (v.startsWith("--") ? [...a, [v.slice(2), all[i + 1]]] : a), []));
const CFG_PATH = join(ROOT, "data/terrain.json");
const cfg = existsSync(CFG_PATH) ? JSON.parse(readFileSync(CFG_PATH, "utf8")) : {};
const STYLE = args.style || cfg.style || "rolling";
const SEED = Number(args.seed ?? cfg.seed ?? 7);
const SCALE = Number(args.scale ?? cfg.scale ?? 1);

const TILE = 3000, STEP = 5, N = TILE / STEP;
// Where each layer sits and how tall its tallest point may rise (px).
const LAYERS = {
  far:  { base: 168, amp: 46, seedOfs: 1 },
  mid:  { base: 200, amp: 40, seedOfs: 2 },
  near: { base: 238, amp: 46, seedOfs: 3 },
};
const LAKE = { center: 1650, halfWidth: 150, waterY: 277 };

function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const TAU = Math.PI * 2;

// Periodic fractal noise in [-1, 1]: integer frequencies so it tiles; amplitude ∝ k^-beta.
function fbm(r, { kMin = 1, kMax = 60, beta = 1.8 } = {}) {
  const waves = [];
  for (let k = kMin; k <= kMax; k++) waves.push([k, Math.pow(k, -beta), r() * TAU]);
  const vals = Array.from({ length: N }, (_, i) => waves.reduce((s, [k, a, p]) => s + a * Math.sin(k * TAU * (i / N) + p), 0));
  const lo = Math.min(...vals), hi = Math.max(...vals);
  return vals.map((v) => ((v - lo) / (hi - lo)) * 2 - 1);
}
const normalize01 = (vals) => { const lo = Math.min(...vals), hi = Math.max(...vals); return vals.map((v) => (v - lo) / (hi - lo)); };

const STYLES = {
  rolling(r) {
    // broad swells + a little texture; the first few octaves carry nearly everything
    const big = fbm(r, { kMin: 4, kMax: 16, beta: 1.5 });
    const fine = fbm(r, { kMin: 12, kMax: 80, beta: 1.4 });
    return normalize01(big.map((v, i) => v + 0.06 * fine[i]));
  },
  ridged(r) {
    // 1 - |noise| makes sharp crests where the noise crosses zero; an envelope varies range height
    const n = fbm(r, { kMin: 3, kMax: 40, beta: 1.5 });
    const env = fbm(r, { kMin: 1, kMax: 4, beta: 1.2 });
    const fine = fbm(r, { kMin: 30, kMax: 100, beta: 1.2 });
    return normalize01(n.map((v, i) => Math.pow(1 - Math.abs(v), 2.2) * (0.55 + 0.45 * (env[i] + 1) / 2) + 0.03 * fine[i]));
  },
  massifs(r) {
    // stratified placement so mountains don't clump; asymmetric bell shapes, highest wins
    const count = 7, out = new Array(N).fill(0);
    for (let m = 0; m < count; m++) {
      const c = ((m + 0.2 + r() * 0.6) / count) * N;
      const w = (90 + r() * 170) / STEP, skew = (r() - 0.5) * 0.8, h = 0.35 + r() * 0.65, ex = 0.9 + r() * 0.8;
      for (let i = 0; i < N; i++) {
        let d = i - c; d = ((d + N / 2) % N + N) % N - N / 2; // wrap
        const x = Math.abs(d) / (w * (d < 0 ? 1 + skew : 1 - skew));
        if (x < 1) out[i] = Math.max(out[i], h * Math.pow(0.5 * (1 + Math.cos(Math.PI * x)), ex));
      }
    }
    const roll = fbm(r, { kMin: 2, kMax: 8, beta: 1.5 });
    const fine = fbm(r, { kMin: 15, kMax: 90, beta: 1.3 });
    return normalize01(out.map((v, i) => Math.max(v, 0.12 + 0.08 * roll[i]) + 0.035 * fine[i] * (0.3 + v)));
  },
  minimal(r) {
    // periodic Catmull-Rom spline through a few points: no fine detail at all
    const pts = 9 + Math.floor(r() * 4);
    const ys = Array.from({ length: pts }, (_, j) => (j % 2 ? 0.15 + r() * 0.35 : 0.5 + r() * 0.5));
    const out = [];
    for (let i = 0; i < N; i++) {
      const t = (i / N) * pts, j = Math.floor(t), f = t - j;
      const p0 = ys[(j - 1 + pts) % pts], p1 = ys[j % pts], p2 = ys[(j + 1) % pts], p3 = ys[(j + 2) % pts];
      out.push(0.5 * (2 * p1 + (-p0 + p2) * f + (2 * p0 - 5 * p1 + 4 * p2 - p3) * f * f + (-p0 + 3 * p1 - 3 * p2 + p3) * f * f * f));
    }
    return normalize01(out);
  },
};
if (!STYLES[STYLE]) { console.error(`unknown style "${STYLE}". Try: ${Object.keys(STYLES).join(", ")}`); process.exit(1); }

function toPath(ys) {
  let d = `M0 300V${ys[0]}`, prev = ys[0];
  for (let i = 1; i <= N; i++) { const y = ys[i % N]; const dy = +(y - prev).toFixed(1); d += `l${STEP} ${dy}`; prev = +(prev + dy).toFixed(1); }
  return d + "V300Z";
}

const layers = {};
for (const [name, L] of Object.entries(LAYERS)) {
  const prof = STYLES[STYLE](rng(SEED * 101 + L.seedOfs));
  const ys = prof.map((v) => +(L.base - v * L.amp * SCALE).toFixed(1));
  layers[name] = { path: toPath(ys), ys, labels: [] };
}

// foreground: low forest edge that dips to the lake
{
  const r = rng(SEED * 101 + 9);
  const roll = fbm(r, { kMin: 3, kMax: 30, beta: 1.6 });
  const ys = roll.map((v, i) => {
    let y = 272 - 9 * v;
    let d = i * STEP - LAKE.center; d = ((d + TILE / 2) % TILE + TILE) % TILE - TILE / 2;
    const x = Math.abs(d) / LAKE.halfWidth;
    if (x < 1.6) { const t = x < 1 ? 1 : 1 - (x - 1) / 0.6; const s = t * t * (3 - 2 * t); y = y * (1 - s) + (LAKE.waterY + 2) * s; }
    return +y.toFixed(1);
  });
  layers.front = { path: toPath(ys), ys, labels: [], lake: { name: "lake", x0: LAKE.center - LAKE.halfWidth, x1: LAKE.center + LAKE.halfWidth, y: LAKE.waterY } };
}

const out = { label: STYLE, style: STYLE, seed: SEED, scale: SCALE, tile: TILE, step: STEP, generated: "tools/terrain.mjs", layers };
writeFileSync(args.out || join(ROOT, "data/skyline.json"), JSON.stringify(out, null, 1));
console.log(`${STYLE} (seed ${SEED}, scale ${SCALE}) → ${args.out || "data/skyline.json"}`);
