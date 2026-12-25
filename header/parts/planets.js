// The naked-eye planets that are really above the horizon at the hour the sky is
// drawn for (see lib/sky.js), placed on the same map as the moon, so real
// conjunctions show up as close pairs.
import { skyPosition, MIN_ELONGATION } from "../lib/sky.js";

const LOOK = {
  mercury: { r: 1.8, color: "#efe2cf", glow: 7 },
  venus:   { r: 3.4, color: "#ffffff", glow: 16 },
  mars:    { r: 2.6, color: "#ff7b4f", glow: 11 },
  jupiter: { r: 3.0, color: "#fff2d6", glow: 13 },
  saturn:  { r: 2.4, color: "#f3dfa0", glow: 10, ring: true },
};

export default function planets(ctx) {
  const bodies = [];
  for (const p of ctx.sky.planets) {
    const look = LOOK[p.name];
    if (p.elongation < MIN_ELONGATION[p.name]) continue;
    const pos = skyPosition(p.lon, ctx.sky);
    if (!pos) continue;
    const { x, y } = pos;
    bodies.push(`<g aria-label="${p.name}">
  <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${look.glow}" fill="url(#glow-${p.name})"/>
  <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${look.r}" fill="${look.color}"/>${look.ring ? `
  <ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${(look.r * 2.1).toFixed(1)}" ry="${(look.r * 0.6).toFixed(1)}" fill="none" stroke="${look.color}" stroke-width=".7" opacity=".8" transform="rotate(-18 ${x.toFixed(1)} ${y.toFixed(1)})"/>` : ""}
</g>`);
  }
  if (!bodies.length) return "";
  const defs = Object.entries(LOOK).map(([n, l]) => `<radialGradient id="glow-${n}"><stop offset="0" stop-color="${l.color}" stop-opacity=".5"/><stop offset="1" stop-color="${l.color}" stop-opacity="0"/></radialGradient>`).join("");
  return `<defs>${defs}</defs><g class="planets-drift">${bodies.join("")}</g>
<style>
.planets-drift { animation: planets-drift 99s linear infinite; }
@keyframes planets-drift { 0%, 100% { transform: translateX(0); } 50% { transform: translateX(-30px); } }
</style>`;
}
