// Shared by the falling-things effects (snow, petals, leaves).
// Every particle is generated once from a fixed seed, then split: the first two
// thirds fall behind the front hills, the rest in front of them.
export function particles(ctx, params, { name, count, make, duration, drift, spin = false }) {
  const r = ctx.random(name);
  const all = Array.from({ length: count }, () => {
    const x = r() * 1250, dur = duration[0] + r() * (duration[1] - duration[0]), delay = r() * dur;
    const spinDur = 2.5 + r() * 3.5;
    return { x, dur, delay, spinDur, shape: make(r) };
  });
  const split = Math.round(count * 2 / 3);
  const set = params.depth === "front" ? all.slice(split) : all.slice(0, split);
  const body = set.map((p) =>
    `<g transform="translate(${p.x.toFixed(0)} 0)"><g class="${name}-fall" style="animation-duration:${p.dur.toFixed(1)}s;animation-delay:-${p.delay.toFixed(1)}s">` +
    `<g${spin ? ` class="${name}-spin" style="animation-duration:${p.spinDur.toFixed(1)}s"` : ""}>${p.shape}</g></g></g>`).join("");
  const css = `<style>
.${name}-fall { animation: ${name}-fall 12s linear infinite; }
@keyframes ${name}-fall { from { transform: translate(0, -12px); } 50% { transform: translate(${Math.round(drift / 2 + 18)}px, 150px); } to { transform: translate(${drift}px, 312px); } }${spin ? `
.${name}-spin { animation: ${name}-spin 4s linear infinite; }
@keyframes ${name}-spin { to { transform: rotate(360deg); } }` : ""}
</style>`;
  return css + `<g>${body}</g>`;
}
