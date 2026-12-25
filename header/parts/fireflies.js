// Summer nights: fireflies wandering and blinking between the tree lines.
// Fourteen small ones behind the front hills, four bigger ones in front. Nothing by day.
export default function fireflies(ctx, { depth = "back" }) {
  if (ctx.mode !== "night") return "";
  const r = ctx.random(`fireflies-${depth}`);
  const front = depth === "front";
  const count = front ? 4 : 14;
  const flies = [];
  for (let i = 0; i < count; i++) {
    const x = front ? 40 + r() * 920 : 20 + r() * 960, y = front ? 240 + r() * 50 : 205 + r() * 65;
    const wander = ["ff-w1", "ff-w2", "ff-w3"][Math.floor(r() * 3)], wd = 6 + r() * 5, bd = 2.5 + r() * 2.5;
    flies.push(`<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)})"><g class="${wander}" style="animation-duration:${wd.toFixed(1)}s;animation-delay:-${(r() * wd).toFixed(1)}s">` +
      `<g class="ff-blink" style="animation-duration:${bd.toFixed(1)}s;animation-delay:-${(r() * bd).toFixed(1)}s">` +
      `<circle r="${front ? 9 : 6}" fill="url(#glow)"/><circle r="${front ? 2.2 : 1.6}" fill="#f4ffb0"/></g></g></g>`);
  }
  return `<defs><radialGradient id="glow"><stop offset="0" stop-color="#d9ff6a" stop-opacity=".7"/><stop offset="1" stop-color="#d9ff6a" stop-opacity="0"/></radialGradient></defs>
<g>${flies.join("")}</g>
<style>
.ff-w1 { animation: ff-w1 8s ease-in-out infinite; } .ff-w2 { animation: ff-w2 8s ease-in-out infinite; } .ff-w3 { animation: ff-w3 8s ease-in-out infinite; }
@keyframes ff-w1 { 0%, 100% { transform: translate(0, 0); } 25% { transform: translate(14px, -9px); } 50% { transform: translate(4px, -20px); } 75% { transform: translate(-12px, -7px); } }
@keyframes ff-w2 { 0%, 100% { transform: translate(0, 0); } 30% { transform: translate(-16px, -6px); } 60% { transform: translate(-6px, 8px); } 80% { transform: translate(10px, -4px); } }
@keyframes ff-w3 { 0%, 100% { transform: translate(0, 0); } 20% { transform: translate(8px, 10px); } 55% { transform: translate(20px, -6px); } 80% { transform: translate(6px, -14px); } }
.ff-blink { animation: ff-blink 4s ease-in-out infinite; }
@keyframes ff-blink { 0%, 100% { opacity: 0; } 15% { opacity: 1; } 45% { opacity: .85; } 60% { opacity: 0; } }
</style>`;
}
