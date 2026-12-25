// Spring: cherry blossom petals drifting on the wind.
import { particles } from "../lib/particles.js";

export default function petals(ctx, params) {
  const colors = ctx.palette.fx;
  return particles(ctx, params, {
    name: "petals", count: 22, duration: [10, 16], drift: -260, spin: true,
    make: (r) => `<ellipse rx="3.2" ry="1.7" fill="${colors[Math.floor(r() * colors.length)]}"/>`,
  });
}
