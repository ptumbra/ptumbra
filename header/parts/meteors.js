// Meteor showers (used by the Perseid and Geminid overrides in seasons.json):
// a few shooting stars streak across the upper sky every so often. Night only.
export default function meteors(ctx, { depth = "back" }) {
  if (ctx.mode !== "night" || depth !== "back") return "";
  const r = ctx.random("meteors");
  const streaks = [];
  for (let i = 0; i < 4; i++) {
    const x = 450 + r() * 480, y = 15 + r() * 70, len = 70 + r() * 60, period = 7 + r() * 9, delay = r() * period;
    streaks.push(`<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) rotate(152)"><line class="meteor" x1="0" y1="0" x2="${len.toFixed(0)}" y2="0" stroke="url(#trail)" stroke-width="1.6" stroke-linecap="round" style="animation-duration:${period.toFixed(1)}s;animation-delay:-${delay.toFixed(1)}s"/></g>`);
  }
  return `<defs><linearGradient id="trail"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient></defs>
${streaks.join("")}
<style>
.meteor { stroke-dasharray: 140; stroke-dashoffset: 140; animation: meteor 10s linear infinite; }
@keyframes meteor { 0% { stroke-dashoffset: 140; opacity: 1; } 6% { stroke-dashoffset: 0; opacity: 1; } 10%, 100% { stroke-dashoffset: -140; opacity: 0; } }
</style>`;
}
