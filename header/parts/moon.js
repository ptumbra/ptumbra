// Tonight's moon: the real phase, lit on the correct side, placed where it sits
// in the sky at the hour it's best seen (see lib/sky.js), with a halo that grows sharply toward full
// (a full moon is about ten times brighter than a half moon).
import { skyPosition } from "../lib/sky.js";

export default function moon(ctx) {
  const { phaseAngle, illumination, waxing } = ctx.moon;
  const pos = skyPosition(ctx.moon.lon, ctx.sky);
  if (!pos || ctx.moon.phaseAngle < 20 || ctx.moon.phaseAngle > 340) return ""; // new moon: lost in the Sun's glare
  const P = ctx.palette, R = 24, { x, y } = pos;

  // Lit shape: the bright limb is a half circle; the terminator is a half ellipse.
  const k = Math.cos((phaseAngle * Math.PI) / 180); // 1 new … -1 full
  const rx = (R * Math.abs(k)).toFixed(2);
  const top = `${x.toFixed(1)} ${(y - R).toFixed(1)}`, bottom = `${x.toFixed(1)} ${(y + R).toFixed(1)}`;
  const crescent = k > 0;
  const lit = waxing
    ? `M${top}A${R} ${R} 0 0 1 ${bottom}A${rx} ${R} 0 0 ${crescent ? 0 : 1} ${top}Z`
    : `M${top}A${R} ${R} 0 0 0 ${bottom}A${rx} ${R} 0 0 ${crescent ? 1 : 0} ${top}Z`;

  const brightness = 0.04 + 0.96 * illumination ** 3.3;
  const haloR = (R + 26 + 70 * brightness).toFixed(0);
  const haloOpacity = (0.1 + 0.45 * brightness).toFixed(2);
  const earthshine = (0.7 * (1 - illumination)).toFixed(2);

  return `<defs><radialGradient id="halo"><stop offset="0" stop-color="${P.glow}" stop-opacity="${haloOpacity}"/><stop offset="1" stop-color="${P.glow}" stop-opacity="0"/></radialGradient></defs>
<g class="moon-drift">
  <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${haloR}" fill="url(#halo)"/>
  <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${R}" fill="${P.earthshine}" opacity="${earthshine}"/>
  <path d="${lit}" fill="${P.moon}"/>
</g>
<style>
.moon-drift { animation: moon-drift 99s linear infinite; }
@keyframes moon-drift { 0%, 100% { transform: translateX(0); } 50% { transform: translateX(-30px); } }
</style>`;
}
