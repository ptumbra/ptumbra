// Twinkling stars. The darker the moon, the more stars show: about 40 under a
// full moon, about 95 at new moon.
export default function stars(ctx) {
  const r = ctx.random("stars");
  const count = Math.round(40 + 55 * (1 - ctx.moon.illumination) ** 1.5);
  const dots = [];
  for (let i = 0; i < 95; i++) {
    const x = r() * 1000, y = 5 + r() * 145, size = [0.6, 0.8, 1.1, 1.4][Math.floor(r() * 4)], delay = r() * 4;
    if (i < count) dots.push(`<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${size}" style="animation-delay:-${delay.toFixed(1)}s"/>`);
  }
  return `<style>
.stars circle { fill: #fff; animation: stars-twinkle 4s ease-in-out infinite; }
@keyframes stars-twinkle { 0%, 100% { opacity: .9; } 50% { opacity: .2; } }
</style>
<g class="stars">${dots.join("")}</g>`;
}
