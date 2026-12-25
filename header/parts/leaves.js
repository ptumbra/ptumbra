// Fall: leaves tumbling across the scene.
import { particles } from "../lib/particles.js";

export default function leaves(ctx, params) {
  const colors = ctx.palette.fx;
  return particles(ctx, params, {
    name: "leaves", count: 14, duration: [9, 14], drift: -220, spin: true,
    make: (r) => {
      const s = (0.8 + r() * 0.4).toFixed(2), c = colors[Math.floor(r() * colors.length)];
      return `<path transform="scale(${s})" d="M0 -5C4 -3 4 3 0 5C-4 3 -4 -3 0 -5Z" fill="${c}"/><path transform="scale(${s})" d="M0 -5V6" stroke="#00000033" stroke-width=".6"/>`;
    },
  });
}
