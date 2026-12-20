// Route definitions for the three dawn mail runs, plus the deterministic
// archipelago each route flies over. Everything is seeded, so a route is the
// same on every visit and screenshots are reproducible.

function seededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

export const ROUTES = [
  {
    id: "first-light",
    name: "First Light",
    tagline: "A gentle hop between sleepy skerries.",
    difficulty: 1,
    seed: 1207,
    ringCount: 5,
    ringRadius: 26,
    fuel: 100,
    wind: { x: 1.6, z: -0.8, gust: 0.6 },
    palette: {
      skyTop: "#7fb2d9", skyMid: "#f6c99b", skyLow: "#ffe3b3",
      seaFar: "#3d7ea6", seaNear: "#1d5b7a", sun: "#fff0c4",
      rock: "#82917a", rockDark: "#5c6e5e", grass: "#8fbc66",
      sand: "#e8d29a", fog: "rgba(246,201,155,",
    },
  },
  {
    id: "crosswind-post",
    name: "Crosswind Post",
    tagline: "Tighter rings, a real crosswind, less fuel.",
    difficulty: 2,
    seed: 4811,
    ringCount: 7,
    ringRadius: 21,
    fuel: 84,
    wind: { x: -5.4, z: 1.8, gust: 2.2 },
    palette: {
      skyTop: "#5f9fc4", skyMid: "#bfe0d8", skyLow: "#fdeed0",
      seaFar: "#2f7d8c", seaNear: "#17586b", sun: "#fff6d8",
      rock: "#54655e", rockDark: "#37463f", grass: "#5f9e57",
      sand: "#ecd9a4", fog: "rgba(191,224,216,",
    },
  },
  {
    id: "ember-run",
    name: "Ember Run",
    tagline: "Dusk, gusts and a thimble of fuel. Good luck.",
    difficulty: 3,
    seed: 90210,
    ringCount: 9,
    ringRadius: 17,
    fuel: 70,
    wind: { x: 8.5, z: -3.4, gust: 4.6 },
    palette: {
      skyTop: "#3c3f6e", skyMid: "#c65d3d", skyLow: "#ffb36b",
      seaFar: "#4a4a72", seaNear: "#26304f", sun: "#ffd9a0",
      rock: "#4c4250", rockDark: "#322b38", grass: "#5d7a4a",
      sand: "#d9b183", fog: "rgba(198,93,61,",
    },
  },
];

// The route is a gentle S-curve heading north (-z). Rings hang over the
// water between islands; the home strip sits past the final ring.
export function buildRoute(route) {
  const rand = seededRandom(route.seed);
  const rings = [];
  let x = 0;
  let z = -420;
  for (let i = 0; i < route.ringCount; i++) {
    x += (rand() - 0.5) * 340;
    x = Math.max(-420, Math.min(420, x));
    const y = 95 + rand() * 130;
    rings.push({ x, y, z, radius: route.ringRadius, taken: false });
    z -= 430 + rand() * 170;
  }
  const runway = { x: x * 0.55, z: z - 520, heading: 0, length: 340, width: 34 };
  const islands = [];
  const span = Math.abs(runway.z) + 900;
  for (let i = 0; i < 90; i++) {
    const ix = (rand() - 0.5) * 2600;
    const iz = 500 - rand() * span;
    const nearRing = rings.some((r) => Math.hypot(r.x - ix, r.z - iz) < 150);
    const nearStrip = Math.abs(ix - runway.x) < 170 && Math.abs(iz - runway.z) < 330;
    const nearStart = Math.hypot(ix, iz) < 260;
    if (nearRing || nearStrip || nearStart) continue;
    islands.push({
      x: ix, z: iz,
      radius: 55 + rand() * 150,
      height: 22 + rand() * 95,
      seed: Math.floor(rand() * 1e9),
      trees: Math.floor(rand() * 7),
      lighthouse: rand() > 0.86,
    });
  }
  // Home island under the strip, plus a starter skerry behind the spawn.
  islands.push({ x: runway.x, z: runway.z, radius: 300, height: 6, seed: 77, trees: 5, lighthouse: true, home: true });
  islands.push({ x: -190, z: 190, radius: 170, height: 46, seed: 31, trees: 6, lighthouse: false });
  islands.push({ x: 260, z: -120, radius: 130, height: 60, seed: 53, trees: 4, lighthouse: true });
  const clouds = [];
  for (let i = 0; i < 46; i++) {
    clouds.push({
      x: (rand() - 0.5) * 3200,
      y: 260 + rand() * 240,
      z: 600 - rand() * span,
      scale: 60 + rand() * 130,
      drift: 0.6 + rand() * 1.4,
    });
  }
  return { rings, runway, islands, clouds };
}

export function islandHeightAt(islands, px, pz) {
  let best = 0;
  for (const isl of islands) {
    const d = Math.hypot(px - isl.x, pz - isl.z);
    if (d < isl.radius) {
      const h = isl.height * Math.pow(1 - d / isl.radius, 1.35);
      if (h > best) best = h;
    }
  }
  return best;
}
