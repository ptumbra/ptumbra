// One parallax layer of hills from data/skyline.json (params.layer: far | mid | near | front).
// near and front carry the season's trees; front also holds Lake Gloriette.
// Each layer is a seamless strip (tile px wide) slid left forever. The strip is drawn
// three times so the view is always covered, wherever the animation starts; the trees
// and lake are drawn on top of all the hill copies, so anything that crosses the
// strip's edge shows whole instead of being cut off by the next copy.

const SPEED = { far: 1000 / 99, mid: 1000 / 60.5, near: 1000 / 35.2, front: 1000 / 17.6 }; // px per second
const TREES = { near: { count: 70, h: [13, 24] }, front: { count: 46, h: [28, 64] } };
const DECIDUOUS_SHARE = { pine: 0, snowcap: 0, cherry: 0.45, mixed: 0.5, foliage: 0.6 };

export default function mountains(ctx, { layer }) {
  const S = ctx.skyline, L = S.layers[layer];
  if (!L) throw new Error(`data/skyline.json has no "${layer}" layer`);
  const P = ctx.palette, T = S.tile;
  const lake = S.layers.front?.lake;
  if (!(T >= ctx.width)) throw new Error(`data/skyline.json tile (${T}) must be at least the banner width (${ctx.width})`);
  // Start with the lake in view, normalised into (-T, 0] so one loop never runs past the copies.
  const wanted = lake ? Math.round(650 - (lake.x0 + lake.x1) / 2) : 0;
  const m = ((wanted % T) + T) % T;
  const start = m === 0 ? 0 : m - T;
  const duration = (T / SPEED[layer]).toFixed(1);

  let extras = "";
  if (TREES[layer]) extras += trees(ctx, layer, L, lake);
  if (layer === "front" && lake) extras = water(ctx, lake) + extras;

  const copies = (id, xs) => xs.map((x) => `<use href="#${id}"${x ? ` x="${x}"` : ""}/>`).join("");
  return `<style>
.mtn-${layer} { animation: mtn-${layer} ${duration}s linear infinite; }
@keyframes mtn-${layer} { from { transform: translateX(${start}px); } to { transform: translateX(${start - T}px); } }
</style>
<defs><path id="ridge" d="${L.path}" fill="${P[layer]}"/>${extras ? `<g id="extras">${extras}</g>` : ""}</defs>
<g class="mtn-${layer}">${copies("ridge", [0, T, 2 * T])}${extras ? copies("extras", [-T, 0, T, 2 * T]) : ""}</g>`;
}

function trees(ctx, layer, L, lake) {
  const { count, h: [hMin, hMax] } = TREES[layer];
  const kind = ctx.season.trees || "pine";
  const share = DECIDUOUS_SHARE[kind] ?? 0;
  const color = layer === "near" ? ctx.palette.treeNear : ctx.palette.treeFront;
  const r = ctx.random(`trees-${layer}`), pick = ctx.random(`tree-kinds-${layer}`);
  const out = [];
  for (let i = 0; i < count; i++) {
    const x = r() * ctx.skyline.tile, h = hMin + r() * (hMax - hMin);
    const roll = pick(), crownPick = pick();
    if (layer === "front" && lake && nearLake(x, lake, ctx.skyline.tile)) continue;
    const y = L.ys[Math.floor(x / ctx.skyline.step) % L.ys.length] + 3;
    out.push(roll < share ? roundTree(x, y, h * 0.85, color, ctx.palette.crowns, crownPick) : pine(x, y, h, color, kind === "snowcap" && ctx.palette.snowcap));
  }
  return `<g>${out.join("")}</g>`;
}

// Distance around the strip, so a lake near one edge also keeps trees off the other edge.
function nearLake(x, lake, T) {
  const center = (lake.x0 + lake.x1) / 2, half = (lake.x1 - lake.x0) / 2 + 50;
  const d = Math.abs(((x - center) % T + T * 1.5) % T - T / 2);
  return d < half;
}

const f = (n) => n.toFixed(0);
function pine(x, y, h, color, snow) {
  const w = h * 0.36;
  let s = `<path d="M${f(x)} ${f(y - h)}L${f(x - w)} ${f(y)}L${f(x + w)} ${f(y)}Z" fill="${color}"/>`;
  if (snow) {
    const t = 0.34, yb = y - h * (1 - t);
    s += `<path d="M${f(x)} ${f(y - h)}L${(x - w * t).toFixed(1)} ${yb.toFixed(1)}L${f(x)} ${(yb + 3).toFixed(1)}L${(x + w * t).toFixed(1)} ${yb.toFixed(1)}Z" fill="${snow}"/>`;
  }
  return s;
}
function roundTree(x, y, h, trunk, crowns, pick) {
  const rr = h * 0.3, cy = y - h * 0.62;
  const c = (k) => crowns[Math.floor(((pick * 7 + k * 3) % 1) * crowns.length) % crowns.length];
  return `<rect x="${(x - 1.5).toFixed(1)}" y="${f(cy)}" width="3" height="${f(y - cy)}" fill="${trunk}"/>` +
    `<circle cx="${(x - 0.55 * rr).toFixed(1)}" cy="${(cy + 0.25 * rr).toFixed(1)}" r="${(rr * 0.8).toFixed(1)}" fill="${c(0)}"/>` +
    `<circle cx="${(x + 0.55 * rr).toFixed(1)}" cy="${(cy + 0.2 * rr).toFixed(1)}" r="${(rr * 0.85).toFixed(1)}" fill="${c(1)}"/>` +
    `<circle cx="${x.toFixed(1)}" cy="${(cy - 0.25 * rr).toFixed(1)}" r="${rr.toFixed(1)}" fill="${c(2)}"/>`;
}

function water(ctx, lake) {
  const P = ctx.palette, r = ctx.random("lake");
  const { x0, x1, y } = lake;
  const shape = `M${x0 - 20} 300C${x0 + 10} ${y + 2} ${x0 + 30} ${y} ${x0 + 60} ${y}L${x1 - 60} ${y}C${x1 - 30} ${y} ${x1 - 10} ${y + 2} ${x1 + 20} 300Z`;
  let shimmer = "";
  for (let i = 0; i < 22; i++) {
    const sx = x0 + 40 + r() * (x1 - x0 - 80), sy = y + 4 + r() * 17, w = 10 + r() * 34;
    shimmer += `<rect x="${f(sx)}" y="${sy.toFixed(1)}" width="${f(w)}" height="1.2" rx=".6" style="animation-delay:-${(r() * 3).toFixed(1)}s"/>`;
  }
  return `<linearGradient id="water" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.water[0]}"/><stop offset="1" stop-color="${P.water[1]}"/></linearGradient>
<path d="${shape}" fill="url(#water)"/><g class="mtn-shimmer" fill="${P.shimmer}">${shimmer}</g>
<style>
.mtn-shimmer rect { animation: mtn-shimmer 3s ease-in-out infinite; }
@keyframes mtn-shimmer { 0%, 100% { opacity: .15; } 50% { opacity: .8; } }
</style>`;
}
