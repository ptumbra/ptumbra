// Where things sit in the banner's sky, facing south (east on the left, west on the right).
//
// The sky is drawn for the best hour tonight to see the moon: the hour between
// 7pm and 5am that puts the moon closest to due south. Planets use the same hour,
// so they only appear if they're really above the horizon then.
// Bodies more than ~85° from due south (near or below the horizon) aren't drawn.
// The sky right of the title is used: x from 475 (east) to 955 (west).
import { wrap180 } from "./astro.js";

/** Planets closer to the Sun than this (degrees) are lost in twilight. */
export const MIN_ELONGATION = { mercury: 18, venus: 15, mars: 30, jupiter: 30, saturn: 30 };

/** rel: degrees east of the point opposite the Sun (which is due south at midnight). */
const relToAntiSun = (lon, sunLon) => wrap180(lon - (sunLon + 180));

export function skyFrame(moonLon, sunLon) {
  const hour = Math.max(-5, Math.min(5, Math.round(relToAntiSun(moonLon, sunLon) / 15))); // hours from midnight
  return { hour, meridian: 15 * hour, label: hour < 0 ? `${12 + hour}pm` : hour === 0 ? "midnight" : `${hour}am` };
}

export function skyPosition(lon, sky) {
  const d = wrap180(relToAntiSun(lon, sky.sunLon) - sky.frame.meridian); // + east of south, - west
  if (Math.abs(d) > 85) return null;
  return { x: 715 - d * (240 / 85), y: 58 + (d / 85) ** 2 * 62 };
}
