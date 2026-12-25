// Small, dependency-free astronomy helpers: moon phase and planet positions.
// Accuracy is a few hours for the moon and well under a degree for the planets,
// which is plenty for deciding what is in tonight's sky.

const RAD = Math.PI / 180;
const norm360 = (a) => ((a % 360) + 360) % 360;
const wrap180 = (a) => ((a + 540) % 360) - 180;

export function julianDay(date) {
  return date.getTime() / 86400000 + 2440587.5;
}

// ---------- Sun & planets (JPL "Approximate Positions of the Planets", 1800–2050) ----------
// [a, e, I, L, longPeri, longNode] at J2000 and their rates per Julian century.
const ELEMENTS = {
  mercury: [[0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593], [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  venus:   [[0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255], [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
  earth:   [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0], [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  mars:    [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891], [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  jupiter: [[5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909], [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  saturn:  [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448], [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
};

function heliocentric(name, T) {
  const [el, rate] = ELEMENTS[name];
  const [a, e, I, L, wBar, node] = el.map((v, i) => v + rate[i] * T);
  const w = wBar - node;
  let M = norm360(L - wBar);
  if (M > 180) M -= 360;
  let E = M + (e / RAD) * Math.sin(M * RAD);
  for (let i = 0; i < 8; i++) {
    const dE = (M - (E - (e / RAD) * Math.sin(E * RAD))) / (1 - e * Math.cos(E * RAD));
    E += dE;
    if (Math.abs(dE) < 1e-7) break;
  }
  const xp = a * (Math.cos(E * RAD) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E * RAD);
  const cw = Math.cos(w * RAD), sw = Math.sin(w * RAD), cn = Math.cos(node * RAD), sn = Math.sin(node * RAD), ci = Math.cos(I * RAD), si = Math.sin(I * RAD);
  return {
    x: (cw * cn - sw * sn * ci) * xp + (-sw * cn - cw * sn * ci) * yp,
    y: (cw * sn + sw * cn * ci) * xp + (-sw * sn + cw * cn * ci) * yp,
    z: sw * si * xp + cw * si * yp,
  };
}

const eclLon = ({ x, y }) => norm360(Math.atan2(y, x) / RAD);

/** Geocentric ecliptic longitude of the Sun and of each naked-eye planet, plus elongation from the Sun. */
export function planets(date) {
  const T = (julianDay(date) - 2451545.0) / 36525;
  const earth = heliocentric("earth", T);
  const sunLon = norm360(eclLon(earth) + 180);
  const out = [];
  for (const name of ["mercury", "venus", "mars", "jupiter", "saturn"]) {
    const p = heliocentric(name, T);
    const g = { x: p.x - earth.x, y: p.y - earth.y, z: p.z - earth.z };
    const lon = eclLon(g);
    const sx = -earth.x, sy = -earth.y, sz = -earth.z;
    const cos = (g.x * sx + g.y * sy + g.z * sz) / (Math.hypot(g.x, g.y, g.z) * Math.hypot(sx, sy, sz));
    const elongation = Math.acos(Math.max(-1, Math.min(1, cos))) / RAD;
    out.push({ name, lon, elongation, side: wrap180(lon - sunLon) > 0 ? "evening" : "morning" });
  }
  return { sunLon, planets: out };
}

// ---------- Moon ----------
const SYNODIC = 29.530588853;
const NEW_MOON_EPOCH = 2451550.09766; // 2000-01-06 18:14 UTC

/** age (days since new), phase angle (0 new → 180 full), illuminated fraction, waxing?, and a name. */
export function moon(date) {
  const age = (((julianDay(date) - NEW_MOON_EPOCH) % SYNODIC) + SYNODIC) % SYNODIC;
  const phaseAngle = (age / SYNODIC) * 360;
  const illumination = (1 - Math.cos(phaseAngle * RAD)) / 2;
  const waxing = age < SYNODIC / 2;
  const names = ["new moon", "waxing crescent", "first quarter", "waxing gibbous", "full moon", "waning gibbous", "last quarter", "waning crescent"];
  const name = names[Math.round(age / (SYNODIC / 8)) % 8];
  return { age, phaseAngle, illumination, waxing, name };
}

export { wrap180, norm360 };
