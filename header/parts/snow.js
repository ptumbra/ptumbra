// Winter: gently falling snow (outlined in daytime so it shows against a pale sky).
import { particles } from "../lib/particles.js";

export default function snow(ctx, params) {
  const night = ctx.mode === "night";
  return particles(ctx, params, {
    name: "snow", count: 70, duration: [9, 18], drift: -120,
    make: (r) => {
      const size = [1, 1.3, 1.6, 2.2][Math.floor(r() * 4)];
      return night ? `<circle r="${size}" fill="#fff" opacity="${(0.6 + size / 6).toFixed(2)}"/>` : `<circle r="${size}" fill="#fff" stroke="#8fb0c8" stroke-width=".5"/>`;
    },
  });
}
