// Skerry Post — Dawn Courier: flight model, route state machine and HUD.
// You are the archipelago's mail pilot: thread every golden post-ring in
// order, watch fuel and crosswind, then land on the home strip.

import { ROUTES, buildRoute, islandHeightAt } from "./levels.js";
import { Renderer } from "./render.js";
import { Controls } from "./input.js";
import { CourierAudio } from "./audio.js";

const canvas = document.getElementById("sky");
const renderer = new Renderer(canvas);
const audio = new CourierAudio();
const $ = (id) => document.getElementById(id);
const els = {
  hud: $("hud"), menu: $("menu"), debrief: $("debrief"), paused: $("paused"),
  routeName: $("routeName"), ringCount: $("ringCount"), compass: $("compass"),
  speed: $("speedRead"), speedBar: $("speedBar"), alt: $("altRead"), altBar: $("altBar"),
  head: $("headRead"), wind: $("windRead"), windBar: $("windBar"),
  fuel: $("fuelRead"), fuelBar: $("fuelBar"), throttle: $("throttleRead"),
  objective: $("objectiveText"), objectiveDist: $("objectiveDist"),
  toast: $("toast"), stall: $("stall"), levelRow: $("levelRow"),
  instruments: document.querySelector(".instruments"),
};

const state = {
  screen: "menu", // menu | flying | paused | debrief
  routeIndex: 0,
  route: ROUTES[0],
  world: buildRoute(ROUTES[0]),
  plane: freshPlane(),
  fuel: ROUTES[0].fuel,
  nextRing: 0,
  ringsTaken: 0,
  combo: 0,
  elapsed: 0,
  cameraMode: "chase",
  particles: [],
  toastUntil: 0,
  time: 0,
  result: null,
  shotMode: false,
  shake: 0,
};

function freshPlane() {
  return {
    x: 0, y: 150, z: 260, heading: 0, bank: 0, pitch: 0,
    vy: 0, speed: 42, throttle: 0.62,
  };
}

function loadRoute(index) {
  state.routeIndex = index;
  state.route = ROUTES[index];
  state.world = buildRoute(state.route);
  state.plane = freshPlane();
  state.fuel = state.route.fuel;
  state.nextRing = 0;
  state.ringsTaken = 0;
  state.combo = 0;
  state.elapsed = 0;
  state.particles = [];
  state.result = null;
  els.routeName.textContent = state.route.name;
}

function startRoute(index) {
  loadRoute(index);
  state.screen = "flying";
  els.menu.classList.add("hidden");
  els.debrief.classList.add("hidden");
  els.paused.classList.add("hidden");
  els.hud.classList.remove("hidden");
  audio.wake();
  showToast(`${state.route.name} — ${state.world.rings.length} rings, then home`, 2.6);
}

function showToast(text, seconds = 1.8) {
  els.toast.textContent = text;
  els.toast.classList.remove("hidden");
  state.toastUntil = state.time + seconds;
}

function burst(x, y, z, colour, count = 42, spread = 15) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.random() * spread;
    state.particles.push({
      x, y, z,
      vx: Math.cos(a) * r, vy: Math.sin(a) * r * 0.8 + 4, vz: (Math.random() - 0.5) * 10,
      life: 1, size: 0.7 + Math.random() * 1.1, colour,
    });
  }
}

const controls = new Controls(canvas, (action) => {
  if (action === "pause" && (state.screen === "flying" || state.screen === "paused")) {
    state.screen = state.screen === "flying" ? "paused" : "flying";
    els.paused.classList.toggle("hidden", state.screen !== "paused");
  } else if (action === "camera" && state.screen === "flying") {
    state.cameraMode = state.cameraMode === "chase" ? "cockpit" : "chase";
    showToast(state.cameraMode === "cockpit" ? "Cockpit view" : "Chase view", 1.1);
  } else if (action === "mute") {
    showToast(audio.toggleMute() ? "Sound off" : "Sound on", 1.1);
  } else if (action === "restart" && state.screen !== "menu") {
    startRoute(state.routeIndex);
  } else if (action === "confirm" && state.screen === "menu") {
    startRoute(state.routeIndex);
  } else if (action === "throttle-up") {
    state.plane.throttle = Math.min(1, state.plane.throttle + 0.07);
  } else if (action === "throttle-down") {
    state.plane.throttle = Math.max(0, state.plane.throttle - 0.07);
  }
});

// Level picker on the menu card.
ROUTES.forEach((route, i) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "level-btn" + (i === 0 ? " selected" : "");
  btn.innerHTML = `<b>${route.name}</b><span class="dots">${"●".repeat(route.difficulty)}${"○".repeat(3 - route.difficulty)}</span>` +
    `<small>${route.tagline}<br>${route.ringCount} rings · fuel ${route.fuel}% · wind ${Math.round(Math.hypot(route.wind.x, route.wind.z) * 1.94)} kt</small>`;
  btn.addEventListener("click", () => {
    state.routeIndex = i;
    loadRoute(i);
    document.querySelectorAll(".level-btn").forEach((b, j) => b.classList.toggle("selected", j === i));
    audio.wake();
  });
  els.levelRow.appendChild(btn);
});
$("startBtn").addEventListener("click", () => startRoute(state.routeIndex));
$("againBtn").addEventListener("click", () => startRoute(state.routeIndex));
$("menuBtn").addEventListener("click", () => {
  state.screen = "menu";
  loadRoute(state.routeIndex);
  els.debrief.classList.add("hidden");
  els.hud.classList.add("hidden");
  els.menu.classList.remove("hidden");
});
$("nextBtn").addEventListener("click", () => {
  startRoute(Math.min(ROUTES.length - 1, state.routeIndex + 1));
});

function objectivePoint() {
  if (state.nextRing < state.world.rings.length) return state.world.rings[state.nextRing];
  const rw = state.world.runway;
  return { x: rw.x, y: 26, z: rw.z + rw.length / 2 };
}

function finishFlight(kind, detail) {
  const plane = state.plane;
  const speedKt = plane.speed * 1.944;
  let score = state.ringsTaken * 1000;
  if (kind === "landed") {
    score += Math.round(state.fuel) * 14;
    score += Math.max(0, 900 - Math.round(state.elapsed) * 6);
    score += Math.max(0, 400 - Math.round(Math.abs(plane.vy) * 55));
  }
  state.result = { kind, score };
  state.screen = "debrief";
  audio.update(0, 0, false);
  if (kind === "landed") audio.fanfare();
  else audio.thud(true);
  $("debriefEyebrow").textContent = kind === "landed" ? "ROUTE COMPLETE" : "ROUTE INTERRUPTED";
  $("debriefTitle").textContent =
    kind === "landed" ? "Mail delivered ✉" :
    kind === "early" ? "Down, but the sack is full" :
    kind === "ditched" ? "A very wet delivery" : "The skerries win this one";
  $("debriefText").textContent = detail;
  $("scoreGrid").innerHTML = [
    ["SCORE", score.toLocaleString("en-US")],
    ["RINGS", `${state.ringsTaken} / ${state.world.rings.length}`],
    ["TIME", `${Math.floor(state.elapsed / 60)}:${String(Math.floor(state.elapsed % 60)).padStart(2, "0")}`],
    ["FUEL LEFT", `${Math.max(0, Math.round(state.fuel))}%`],
    ["TOUCHDOWN", `${Math.round(speedKt)} kt`],
  ].map(([k, v]) => `<div><small>${k}</small><strong>${v}</strong></div>`).join("");
  $("nextBtn").style.display = kind === "landed" && state.routeIndex < ROUTES.length - 1 ? "" : "none";
  els.debrief.classList.remove("hidden");
}

function checkRing(prevZ) {
  const ring = state.world.rings[state.nextRing];
  if (!ring) return;
  const p = state.plane;
  const dist = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
  const crossed = prevZ > ring.z && p.z <= ring.z;
  const inMouth = Math.hypot(p.x - ring.x, p.y - ring.y) < ring.radius * 0.92;
  if (dist < ring.radius * 0.85 || (crossed && inMouth)) {
    ring.taken = true;
    state.ringsTaken++;
    state.nextRing++;
    state.combo++;
    state.fuel = Math.min(100, state.fuel + 2.5); // a splash of avgas at each post
    burst(ring.x, ring.y, ring.z, "#ffd76e", 46, 17);
    burst(ring.x, ring.y, ring.z, "#fff6e3", 22, 10);
    audio.ringChime(state.combo);
    if (state.nextRing >= state.world.rings.length) {
      showToast("All mail posted — bring her home to the strip", 3);
    } else {
      showToast(`Ring ${state.ringsTaken} of ${state.world.rings.length} ✉`, 1.6);
    }
  } else if (crossed && !inMouth) {
    state.combo = 0;
    showToast("Missed the ring — circle back for it", 2.2);
  }
}

function checkGround() {
  const p = state.plane;
  const ground = Math.max(0, islandHeightAt(state.world.islands, p.x, p.z));
  if (p.y > ground + 2.2) return;
  const rw = state.world.runway;
  const onStrip = Math.abs(p.x - rw.x) < rw.width / 2 + 7 && Math.abs(p.z - rw.z) < rw.length / 2;
  const headingErr = Math.abs(((p.heading % (Math.PI * 2)) + Math.PI * 3) % (Math.PI * 2) - Math.PI);
  const gentle = p.vy > -7.5 && p.speed * 1.944 < 86 && Math.abs(p.bank) < 0.55 && headingErr < 0.65;
  burst(p.x, Math.max(2, p.y), p.z, ground < 1 ? "#cfeaf2" : "#d9c9a4", 60, 13);
  state.shake = 1;
  if (onStrip && gentle && state.nextRing >= state.world.rings.length) {
    finishFlight("landed", "Wheels kiss the strip, the sack comes off, and somewhere a kettle goes on. " +
      "Every letter in the archipelago is exactly where it should be.");
  } else if (onStrip && gentle) {
    finishFlight("early", "A tidy landing — but the mail sack is still full. The post-rings come first, pilot.");
  } else if (ground < 1) {
    finishFlight("ditched", "The floats were not consulted about that arrival. The letters, mercifully, float.");
  } else {
    finishFlight("crashed", "That skerry was considerably more solid than it looked from altitude. " +
      "The plane will fly again; pride takes longer to repair.");
  }
}

function stepFlight(dt) {
  const p = state.plane;
  state.elapsed += dt;
  const roll = controls.rollCommand();
  const pitchCmd = controls.pitchCommand();
  p.throttle = Math.max(0, Math.min(1, p.throttle + controls.throttleDelta() * dt * 0.55));

  const bankTarget = roll * 0.98;
  p.bank += (bankTarget - p.bank) * Math.min(1, dt * 3.4);
  const stalled = p.speed < 25;
  const pitchTarget = stalled ? -0.34 : pitchCmd * 0.44 - Math.abs(p.bank) * 0.05;
  p.pitch += (pitchTarget - p.pitch) * Math.min(1, dt * 2.6);

  const engineOn = state.fuel > 0;
  const targetSpeed = (engineOn ? 15 + p.throttle * 54 : 13) - Math.sin(p.pitch) * 26;
  p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 0.55);
  p.speed = Math.max(11, Math.min(76, p.speed));

  const turnRate = Math.tan(p.bank) * 9.81 / Math.max(26, p.speed);
  p.heading += Math.max(-0.85, Math.min(0.85, turnRate)) * dt;

  const liftSink = stalled ? -9.5 : -1.1 - Math.abs(p.bank) * 2.4;
  p.vy = Math.sin(p.pitch) * p.speed + liftSink;

  const wind = state.route.wind;
  const gust = Math.sin(state.time * 0.9 + p.z * 0.002) * wind.gust;
  const prevZ = p.z;
  p.x += (Math.sin(p.heading) * p.speed + wind.x + gust) * dt;
  p.z += (-Math.cos(p.heading) * p.speed + wind.z) * dt;
  p.y += p.vy * dt;
  p.y = Math.min(p.y, 430);
  state.shake = stalled ? Math.min(1, state.shake + dt * 2) : Math.max(0, state.shake - dt * 2.2);
  els.stall.classList.toggle("hidden", !stalled);

  if (engineOn) {
    state.fuel -= (0.14 + p.throttle * p.throttle * 0.62) * dt;
    if (state.fuel <= 0) {
      state.fuel = 0;
      showToast("Fuel exhausted — glide her in, pilot", 3);
    } else if (state.fuel < 14 && Math.floor(state.elapsed) % 6 === 0 && dt > 0) {
      // occasional reminder, throttled by the toast timer itself
      if (state.time > state.toastUntil) showToast("Fuel low — the strip is your friend", 1.8);
    }
  }
  checkRing(prevZ);
  checkGround();
  audio.update(p.throttle, p.speed, state.screen === "flying");
}

function stepMenuBackdrop(dt) {
  // A slow scenic circuit behind the menu card.
  const p = state.plane;
  p.heading = Math.sin(state.time * 0.07) * 0.35;
  p.bank = Math.sin(state.time * 0.07 + 0.6) * 0.3;
  p.pitch = Math.sin(state.time * 0.23) * 0.06;
  p.speed = 40;
  p.x += Math.sin(p.heading) * p.speed * dt;
  p.z += -Math.cos(p.heading) * p.speed * dt;
  p.y = 158 + Math.sin(state.time * 0.31) * 14;
  if (p.z < -2600) { p.z = 320; p.x = 0; }
}

function cameraFor() {
  const p = state.plane;
  const shakeX = state.shake * (Math.random() - 0.5) * 1.6;
  const shakeY = state.shake * (Math.random() - 0.5) * 1.2;
  if (state.cameraMode === "cockpit" && state.screen !== "menu") {
    return {
      x: p.x + Math.sin(p.heading) * 3 + shakeX,
      y: p.y + 3.2 + shakeY,
      z: p.z - Math.cos(p.heading) * 3,
      heading: p.heading,
      pitch: p.pitch * 0.85,
    };
  }
  return {
    x: p.x - Math.sin(p.heading) * 40 + shakeX,
    y: p.y + 13.5 + shakeY,
    z: p.z + Math.cos(p.heading) * 40,
    heading: p.heading,
    pitch: p.pitch * 0.5 - 0.055,
  };
}

// Compass strip: three repeats of the rose at 2px per degree, labels
// absolutely positioned so the needle math stays exact at any heading.
{
  const points = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
  for (let repeat = 0; repeat < 3; repeat++) {
    for (let deg = 0; deg < 360; deg += 15) {
      const tick = document.createElement("span");
      tick.textContent = deg % 45 === 0 ? points[deg / 45] : "·";
      tick.style.left = `${(repeat * 360 + deg) * 2}px`;
      els.compass.appendChild(tick);
    }
  }
}

function updateHud() {
  // The cockpit has its own dials; the DOM gauges would double up.
  els.instruments.style.display = state.cameraMode === "cockpit" ? "none" : "";
  const p = state.plane;
  const speedKt = p.speed * 1.944;
  const headingDeg = ((p.heading * 180 / Math.PI) % 360 + 360) % 360;
  els.speed.textContent = Math.round(speedKt);
  els.speedBar.style.width = `${Math.min(100, speedKt / 1.45)}%`;
  els.alt.textContent = Math.max(0, Math.round(p.y * 3.28)).toLocaleString("en-US");
  els.altBar.style.width = `${Math.min(100, p.y / 4.3)}%`;
  els.head.textContent = `${String(Math.round(headingDeg)).padStart(3, "0")}°`;
  const wind = state.route.wind;
  const windKt = Math.round(Math.hypot(wind.x, wind.z) * 1.944);
  els.wind.textContent = windKt < 4 ? "wind calm" : `wind ${windKt} kt ${wind.x > 0 ? "→" : "←"}`;
  els.windBar.style.width = `${Math.min(100, windKt * 3.4)}%`;
  els.fuel.textContent = `${Math.max(0, Math.round(state.fuel))}%`;
  els.fuelBar.style.width = `${Math.max(0, Math.min(100, state.fuel))}%`;
  els.throttle.textContent = `throttle ${Math.round(p.throttle * 100)}%`;
  els.ringCount.textContent = `${state.ringsTaken} / ${state.world.rings.length}`;
  els.compass.style.transform = `translateX(${-(360 + headingDeg) * 2}px)`;
  const target = objectivePoint();
  const dist = Math.hypot(p.x - target.x, p.y - target.y, p.z - target.z);
  els.objective.textContent = state.nextRing < state.world.rings.length
    ? `Thread ring ${state.nextRing + 1} of ${state.world.rings.length}`
    : "Land on the home strip — slow & gentle";
  els.objectiveDist.textContent = `${Math.round(dist)} m`;
  if (state.time > state.toastUntil) els.toast.classList.add("hidden");
}

// Deterministic poses for screenshots: ?shot=cover|flight|cockpit|dusk|menu
function applyShot(name) {
  state.shotMode = true;
  const pose = (routeIdx, ringIdx, back, side, up, bank, mode, fuel, taken) => {
    loadRoute(routeIdx);
    const ring = state.world.rings[ringIdx];
    state.world.rings.forEach((r, i) => { r.taken = i < taken; });
    state.ringsTaken = taken;
    state.nextRing = taken;
    state.fuel = fuel;
    state.elapsed = 74;
    state.cameraMode = mode;
    state.plane = {
      x: ring.x + side, y: ring.y + up, z: ring.z + back,
      heading: Math.atan2(ring.x - (ring.x + side), back),
      bank, pitch: 0.04, vy: 0, speed: 47, throttle: 0.7,
    };
    state.screen = "flying";
    els.menu.classList.add("hidden");
    els.hud.classList.remove("hidden");
  };
  if (name === "cover") pose(0, 1, 195, -36, 8, 0.3, "chase", 82, 1);
  else if (name === "flight") pose(0, 2, 275, 52, 22, -0.24, "chase", 71, 2);
  else if (name === "cockpit") pose(1, 2, 245, -30, 5, 0.18, "cockpit", 63, 2);
  else if (name === "dusk") pose(2, 3, 225, 44, 14, -0.38, "chase", 44, 3);
  else if (name === "menu") { state.shotMode = false; }
  if (name !== "menu") showToast("", 0);
}

const shot = new URLSearchParams(window.location.search).get("shot");
loadRoute(0);
if (shot) applyShot(shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  if (!state.shotMode) {
    if (state.screen === "flying") stepFlight(dt);
    else if (state.screen === "menu") stepMenuBackdrop(dt);
  }
  for (const pt of state.particles) {
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    pt.vy -= 6 * dt;
    pt.life -= dt * 0.75;
  }
  state.particles = state.particles.filter((pt) => pt.life > 0);
  renderer.draw({
    route: state.route,
    world: state.world,
    plane: state.plane,
    camera: cameraFor(),
    cameraMode: state.cameraMode,
    screen: state.screen,
    showPlane: true,
    nextRingIndex: state.nextRing,
    allRingsDone: state.nextRing >= state.world.rings.length,
    objective: objectivePoint(),
    particles: state.particles,
    time: state.time,
    speedKt: state.plane.speed * 1.944,
    fuel: state.fuel,
  });
  if (state.screen === "flying" || state.screen === "paused") updateHud();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
