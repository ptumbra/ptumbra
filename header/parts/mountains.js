// One parallax layer of hills from data/skyline.json (params.layer: far | mid | near | front).
// near and front carry the season's trees.
// Each layer is a seamless strip (tile px wide) slid left forever. The strip is drawn
// three times so the view is always covered, wherever the animation starts; the trees
// are drawn on top of all the hill copies, so a tree that crosses the strip's edge
// shows whole instead of being cut off by the next copy.

const SPEED = { far: 1000 / 99, mid: 1000 / 60.5, near: 1000 / 35.2, front: 1000 / 17.6 }; // px per second
const TREES = { near: { count: 70, h: [13, 24] }, front: { count: 46, h: [28, 64] } };
const START = -1000; // which stretch of the strip is in view when the page loads
const DECIDUOUS_SHARE = { pine: 0, snowcap: 0, cherry: 0.45, mixed: 0.5, foliage: 0.6 };

export default function mountains(ctx, { layer }) {
  const S = ctx.skyline, L = S.layers[layer];
  if (!L) throw new Error(`data/skyline.json has no "${layer}" layer`);
  const P = ctx.palette, T = S.tile;
  if (!(T >= ctx.width)) throw new Error(`data/skyline.json tile (${T}) must be at least the banner width (${ctx.width})`);
  // Normalise the start into (-T, 0] so one loop never runs past the copies.
  const m = ((START % T) + T) % T;
  const start = m === 0 ? 0 : m - T;
  const duration = (T / SPEED[layer]).toFixed(1);

  const extras = TREES[layer] ? trees(ctx, layer, L) : "";

  const copies = (id, xs) => xs.map((x) => `<use href="#${id}"${x ? ` x="${x}"` : ""}/>`).join("");
  return `<style>
.mtn-${layer} { animation: mtn-${layer} ${duration}s linear infinite; }
@keyframes mtn-${layer} { from { transform: translateX(${start}px); } to { transform: translateX(${start - T}px); } }
</style>
<defs><path id="ridge" d="${L.path}" fill="${P[layer]}"/>${extras ? `<g id="extras">${extras}</g>` : ""}</defs>
<g class="mtn-${layer}">${copies("ridge", [0, T, 2 * T])}${extras ? copies("extras", [-T, 0, T, 2 * T]) : ""}</g>`;
}

function trees(ctx, layer, L) {
  const { count, h: [hMin, hMax] } = TREES[layer];
  const kind = ctx.season.trees || "pine";
  const share = DECIDUOUS_SHARE[kind] ?? 0;
  const color = layer === "near" ? ctx.palette.treeNear : ctx.palette.treeFront;
  const r = ctx.random(`trees-${layer}`), pick = ctx.random(`tree-kinds-${layer}`);
  const out = [];
  for (let i = 0; i < count; i++) {
    const x = r() * ctx.skyline.tile, h = hMin + r() * (hMax - hMin);
    const roll = pick(), crownPick = pick();
    const y = L.ys[Math.floor(x / ctx.skyline.step) % L.ys.length] + 3;
    out.push(roll < share ? roundTree(x, y, h * 0.85, color, ctx.palette.crowns, crownPick) : pine(x, y, h, color, kind === "snowcap" && ctx.palette.snowcap));
  }
  return `<g>${out.join("")}</g>`;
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
