// Canvas renderer: a small hand-rolled 3D projection (no engine, no
// library) drawing a low-poly archipelago — faceted islands, a sparkling
// sea, golden post-rings, clouds, lighthouses and the little mail plane
// itself in chase or cockpit view.

const TAU = Math.PI * 2;

function rgbOf(colour) {
  if (colour.startsWith("rgb")) return colour.match(/\d+/g).slice(0, 3).map(Number);
  const n = parseInt(colour.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mix(colourA, colourB, t) {
  const a = rgbOf(colourA);
  const b = rgbOf(colourB);
  const [r, g, bl] = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `rgb(${r},${g},${bl})`;
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    const w = window.innerWidth;
    const h = window.innerHeight;
    if (this.canvas.width !== Math.round(w * dpr)) {
      this.canvas.width = Math.round(w * dpr);
      this.canvas.height = Math.round(h * dpr);
    }
    this.w = this.canvas.width;
    this.h = this.canvas.height;
    this.unit = this.h / 720;
  }

  // World -> camera space. Heading 0 faces north (-z); depth is metres
  // ahead of the camera, right/up are metres off axis.
  project(p) {
    const dx = p.x - this.cam.x;
    const dy = p.y - this.cam.y;
    const dz = p.z - this.cam.z;
    const sin = Math.sin(this.cam.heading);
    const cos = Math.cos(this.cam.heading);
    const depth0 = dx * sin - dz * cos;
    const right = dx * cos + dz * sin;
    const cp = Math.cos(this.cam.pitch);
    const sp = Math.sin(this.cam.pitch);
    const depth = depth0 * cp + dy * sp;
    const up = dy * cp - depth0 * sp;
    if (depth < 2) return null;
    const f = this.h * 0.92;
    return {
      x: this.w / 2 + (right / depth) * f,
      y: this.h * 0.52 - (up / depth) * f,
      depth,
      scale: f / depth,
    };
  }

  poly(points, fill) {
    const ctx = this.ctx;
    ctx.beginPath();
    points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();
  }

  draw(view) {
    this.resize();
    const { palette } = view.route;
    this.palette = palette;
    this.view = view;
    this.cam = view.camera;
    const ctx = this.ctx;
    const horizon = this.project({ x: this.cam.x + Math.sin(this.cam.heading) * 4000, y: 0, z: this.cam.z - Math.cos(this.cam.heading) * 4000 });
    this.horizonY = horizon ? horizon.y : this.h * 0.52;

    this.drawSky(palette);
    this.drawSea(palette);
    this.drawWorld(view);
    this.drawParticles(view.particles);
    if (view.cameraMode === "cockpit") this.drawCockpit(view);
    else if (view.showPlane) this.drawPlane(view);
    this.drawObjectiveMarker(view);
    this.drawVignette(view);
  }

  drawSky(p) {
    const ctx = this.ctx;
    const grad = ctx.createLinearGradient(0, 0, 0, Math.max(this.horizonY, 1));
    grad.addColorStop(0, p.skyTop);
    grad.addColorStop(0.62, p.skyMid);
    grad.addColorStop(1, p.skyLow);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.w, Math.max(this.horizonY, 0));
    // Sun: fixed low in the east-north-east, so it swings as you turn.
    const sunDir = { x: this.cam.x + 2600, y: 330, z: this.cam.z - 3400 };
    const s = this.project(sunDir);
    if (s) {
      const glow = ctx.createRadialGradient(s.x, s.y, 4, s.x, s.y, 260 * this.unit);
      glow.addColorStop(0, p.sun);
      glow.addColorStop(0.18, "rgba(255,214,150,.75)");
      glow.addColorStop(1, "rgba(255,190,120,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(s.x - 280 * this.unit, s.y - 280 * this.unit, 560 * this.unit, 560 * this.unit);
      ctx.beginPath();
      ctx.arc(s.x, s.y, 34 * this.unit, 0, TAU);
      ctx.fillStyle = p.sun;
      ctx.fill();
    }
    // Distant headlands silhouetted on the horizon.
    ctx.fillStyle = "rgba(38,66,84,.38)";
    for (let i = 0; i < 7; i++) {
      const ang = i * 0.9 + 0.4;
      const hx = this.cam.x + Math.sin(ang) * 5200;
      const hz = this.cam.z - Math.cos(ang) * 5200;
      const base = this.project({ x: hx, y: 0, z: hz });
      const peak = this.project({ x: hx, y: 190 + (i % 3) * 90, z: hz });
      if (!base || !peak) continue;
      const halfW = 620 * this.unit;
      ctx.beginPath();
      ctx.moveTo(base.x - halfW, this.horizonY + 2);
      ctx.lineTo(peak.x - halfW * 0.25, peak.y);
      ctx.lineTo(peak.x + halfW * 0.3, peak.y + 26 * this.unit);
      ctx.lineTo(base.x + halfW, this.horizonY + 2);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawSea(p) {
    const ctx = this.ctx;
    const grad = ctx.createLinearGradient(0, this.horizonY, 0, this.h);
    grad.addColorStop(0, p.seaFar);
    grad.addColorStop(0.35, mix(p.seaFar, p.seaNear, 0.55));
    grad.addColorStop(1, p.seaNear);
    ctx.fillStyle = grad;
    ctx.fillRect(0, Math.max(this.horizonY, 0), this.w, this.h);
    // Sun glitter: short bright dashes scattered on a world grid, so they
    // stream past as you fly and sell the speed over water.
    const t = this.view.time;
    ctx.lineCap = "round";
    for (let gx = -14; gx <= 14; gx++) {
      for (let gz = -16; gz <= 6; gz++) {
        const wx = Math.round(this.cam.x / 90) * 90 + gx * 90 + ((gx * 37 + gz * 91) % 53);
        const wz = Math.round(this.cam.z / 90) * 90 + gz * 90 + ((gx * 61 + gz * 29) % 47);
        const s = this.project({ x: wx, y: 0.4, z: wz });
        if (!s || s.depth > 2600) continue;
        const tw = 0.5 + 0.5 * Math.sin(t * 2.4 + gx * 1.7 + gz * 2.3);
        const len = Math.min(46, 5 * s.scale) * (0.6 + tw * 0.7);
        ctx.strokeStyle = `rgba(255,226,170,${0.10 + tw * 0.30 * Math.max(0, 1 - s.depth / 2600)})`;
        ctx.lineWidth = Math.max(1, 0.55 * s.scale * this.unit);
        ctx.beginPath();
        ctx.moveTo(s.x - len / 2, s.y);
        ctx.lineTo(s.x + len / 2, s.y);
        ctx.stroke();
      }
    }
    // A pale foam ring where water meets each island is drawn with the
    // island itself; here we just soften the horizon line.
    ctx.fillStyle = "rgba(255,240,210,.35)";
    ctx.fillRect(0, this.horizonY - 1, this.w, 2);
  }

  drawWorld(view) {
    const items = [];
    for (const isl of view.world.islands) {
      const d = Math.hypot(isl.x - this.cam.x, isl.z - this.cam.z);
      if (d < 3400) items.push({ d, kind: "island", isl });
    }
    for (const cloud of view.world.clouds) {
      const d = Math.hypot(cloud.x - this.cam.x, cloud.z - this.cam.z);
      if (d < 3600) items.push({ d, kind: "cloud", cloud });
    }
    const rw = view.world.runway;
    items.push({ d: Math.hypot(rw.x - this.cam.x, rw.z - this.cam.z), kind: "runway" });
    view.world.rings.forEach((ring, i) => {
      const d = Math.hypot(ring.x - this.cam.x, ring.z - this.cam.z);
      if (d < 3400) items.push({ d, kind: "ring", ring, index: i });
    });
    items.sort((a, b) => b.d - a.d);
    for (const item of items) {
      if (item.kind === "island") this.drawIsland(item.isl, item.d);
      else if (item.kind === "cloud") this.drawCloud(item.cloud, item.d);
      else if (item.kind === "runway") this.drawRunway(view);
      else this.drawRing(item.ring, item.index, view);
    }
    this.drawBirds(view);
  }

  islandRim(isl, steps = 14) {
    const pts = [];
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * TAU;
      const wobble = 0.78 + 0.34 * Math.abs(Math.sin(isl.seed * 0.001 + i * 2.39));
      pts.push({
        x: isl.x + Math.cos(a) * isl.radius * wobble,
        y: 0,
        z: isl.z + Math.sin(a) * isl.radius * wobble,
        a,
      });
    }
    return pts;
  }

  drawIsland(isl, dist) {
    const p = this.palette;
    const rim = this.islandRim(isl);
    const peakWorld = { x: isl.x, y: isl.height, z: isl.z };
    const peak = this.project(peakWorld);
    if (!peak) return;
    const fogT = Math.min(0.72, dist / 3400);
    const screen = rim.map((pt) => this.project(pt));
    // Foam + sand apron first, slightly wider than the rock.
    const apron = rim.map((pt) => this.project({
      x: isl.x + (pt.x - isl.x) * 1.14, y: 0.3, z: isl.z + (pt.z - isl.z) * 1.14,
    }));
    if (apron.every(Boolean)) this.poly(apron, mix(p.sand, "#ffffff", 0.25));
    // Facets: peak to each rim segment, shaded by facing.
    for (let i = 0; i < rim.length; i++) {
      const a = screen[i];
      const b = screen[(i + 1) % rim.length];
      if (!a || !b) continue;
      const facing = 0.5 + 0.5 * Math.cos(rim[i].a - 0.7);
      const base = isl.height < 20 ? p.grass : (i % 3 === 0 ? p.grass : p.rock);
      const shaded = mix(mix(base, p.rockDark, (1 - facing) * 0.55), "#f6c99b", fogT * 0.8);
      this.poly([peak, a, b], shaded);
    }
    // A grassy cap so peaks read green, not bare rock.
    if (isl.height > 26) {
      const capY = isl.height * 0.66;
      const capR = isl.radius * 0.3;
      const cap = [];
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        const s = this.project({ x: isl.x + Math.cos(a) * capR, y: capY, z: isl.z + Math.sin(a) * capR });
        if (s) cap.push(s);
      }
      if (cap.length > 4) this.poly(cap, mix(p.grass, "#f6c99b", fogT * 0.7));
    }
    if (dist < 1500) this.drawTrees(isl);
    if (isl.lighthouse && dist < 2400) this.drawLighthouse(isl);
    if (isl.home && dist < 1600) this.drawVillage(isl);
  }

  drawTrees(isl) {
    const ctx = this.ctx;
    for (let i = 0; i < isl.trees; i++) {
      const a = isl.seed * 0.01 + i * 2.4;
      const rr = isl.radius * (0.3 + (i % 3) * 0.16);
      const tx = isl.x + Math.cos(a) * rr;
      const tz = isl.z + Math.sin(a) * rr;
      const ty = isl.height * Math.pow(1 - rr / isl.radius, 1.35);
      const base = this.project({ x: tx, y: ty, z: tz });
      const top = this.project({ x: tx, y: ty + 13, z: tz });
      if (!base || !top) continue;
      const w = Math.max(1.5, 3.4 * base.scale * this.unit);
      ctx.fillStyle = "#2e5d3a";
      ctx.beginPath();
      ctx.moveTo(base.x - w, base.y);
      ctx.lineTo(top.x, top.y);
      ctx.lineTo(base.x + w, base.y);
      ctx.closePath();
      ctx.fill();
    }
  }

  drawLighthouse(isl) {
    const ctx = this.ctx;
    const bx = isl.x + isl.radius * 0.34;
    const bz = isl.z - isl.radius * 0.2;
    const by = isl.height * 0.55;
    const base = this.project({ x: bx, y: by, z: bz });
    const top = this.project({ x: bx, y: by + 34, z: bz });
    if (!base || !top) return;
    const w = Math.max(2, 3.2 * base.scale * this.unit);
    for (let i = 0; i < 4; i++) {
      const y0 = base.y + (top.y - base.y) * (i / 4);
      const y1 = base.y + (top.y - base.y) * ((i + 1) / 4);
      ctx.fillStyle = i % 2 ? "#c8402e" : "#fff6e3";
      ctx.fillRect(base.x - w * (1 - i * 0.12), y1, w * 2 * (1 - i * 0.12), y0 - y1 + 1);
    }
    ctx.fillStyle = "#17303c";
    ctx.fillRect(top.x - w * 0.8, top.y - 5 * this.unit, w * 1.6, 6 * this.unit);
    // Rotating beam, strongest at dusk.
    const ang = this.view.time * 0.7 + isl.seed;
    const beam = ctx.createLinearGradient(top.x, top.y, top.x + Math.cos(ang) * 240 * this.unit, top.y + Math.sin(ang) * 46 * this.unit);
    beam.addColorStop(0, "rgba(255,240,180,.5)");
    beam.addColorStop(1, "rgba(255,240,180,0)");
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(top.x, top.y);
    ctx.lineTo(top.x + Math.cos(ang) * 250 * this.unit, top.y + Math.sin(ang) * 46 * this.unit - 13 * this.unit);
    ctx.lineTo(top.x + Math.cos(ang) * 250 * this.unit, top.y + Math.sin(ang) * 46 * this.unit + 13 * this.unit);
    ctx.closePath();
    ctx.fill();
  }

  drawVillage(isl) {
    const ctx = this.ctx;
    const spots = [[-0.42, 0.3], [-0.3, 0.46], [0.38, 0.34], [0.5, 0.16], [-0.52, 0.08]];
    for (const [fx, fz] of spots) {
      const hx = isl.x + isl.radius * fx;
      const hz = isl.z + isl.radius * fz;
      const base = this.project({ x: hx, y: 6, z: hz });
      const roof = this.project({ x: hx, y: 17, z: hz });
      if (!base || !roof) continue;
      const w = Math.max(2, 7 * base.scale * this.unit);
      ctx.fillStyle = "#fff3da";
      ctx.fillRect(base.x - w, roof.y, w * 2, base.y - roof.y);
      ctx.fillStyle = "#b6492f";
      ctx.beginPath();
      ctx.moveTo(base.x - w * 1.25, roof.y);
      ctx.lineTo(base.x, roof.y - w * 0.8);
      ctx.lineTo(base.x + w * 1.25, roof.y);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(255,205,110,.95)";
      ctx.fillRect(base.x - w * 0.3, roof.y + (base.y - roof.y) * 0.4, w * 0.6, w * 0.6);
    }
  }

  drawCloud(cloud, dist) {
    const ctx = this.ctx;
    const driftX = cloud.x + Math.sin(this.view.time * 0.02 * cloud.drift + cloud.z) * 30;
    const c = this.project({ x: driftX, y: cloud.y, z: cloud.z });
    if (!c) return;
    const s = cloud.scale * c.scale * this.unit * 0.33;
    const alpha = Math.max(0.08, 0.32 - dist / 7000);
    const puffs = [[0, 0, 1], [-0.75, 0.14, 0.72], [0.78, 0.12, 0.78], [-0.34, -0.24, 0.66], [0.4, -0.2, 0.6]];
    for (const [ox, oy, os] of puffs) {
      ctx.beginPath();
      ctx.ellipse(c.x + ox * s, c.y + oy * s * 0.5, s * os, s * os * 0.42, 0, 0, TAU);
      ctx.fillStyle = `rgba(255,244,226,${alpha})`;
      ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(c.x, c.y + s * 0.22, s * 1.15, s * 0.3, 0, 0, TAU);
    ctx.fillStyle = `rgba(214,150,130,${alpha * 0.55})`;
    ctx.fill();
  }

  drawRunway(view) {
    const rw = view.world.runway;
    const ctx = this.ctx;
    const halfL = rw.length / 2;
    const halfW = rw.width / 2;
    const corners = [
      { x: rw.x - halfW, y: 7, z: rw.z + halfL },
      { x: rw.x + halfW, y: 7, z: rw.z + halfL },
      { x: rw.x + halfW, y: 7, z: rw.z - halfL },
      { x: rw.x - halfW, y: 7, z: rw.z - halfL },
    ].map((p) => this.project(p));
    if (!corners.every(Boolean)) return;
    this.poly(corners, "#3d454c");
    // Edge lights + centreline dashes, brighter once the rings are done.
    const lit = view.allRingsDone;
    for (let i = 0; i <= 10; i++) {
      const z = rw.z + halfL - (i / 10) * rw.length;
      for (const side of [-1, 1]) {
        const s = this.project({ x: rw.x + side * halfW, y: 8, z });
        if (!s) continue;
        ctx.beginPath();
        ctx.arc(s.x, s.y, Math.max(1.2, 0.9 * s.scale * this.unit), 0, TAU);
        ctx.fillStyle = lit ? "#ffd76e" : "rgba(255,215,110,.55)";
        ctx.fill();
      }
      if (i % 2 === 0 && i < 10) {
        const a = this.project({ x: rw.x, y: 7.4, z });
        const b = this.project({ x: rw.x, y: 7.4, z: z - rw.length / 20 });
        if (a && b) {
          ctx.strokeStyle = "rgba(255,248,230,.9)";
          ctx.lineWidth = Math.max(1, 0.8 * a.scale * this.unit);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }
    // Threshold piano keys at the approach end.
    for (let i = -2; i <= 2; i++) {
      const a = this.project({ x: rw.x + i * 6, y: 7.4, z: rw.z + halfL - 6 });
      const b = this.project({ x: rw.x + i * 6, y: 7.4, z: rw.z + halfL - 34 });
      if (!a || !b) continue;
      ctx.strokeStyle = "#fff8e6";
      ctx.lineWidth = Math.max(1, 1.6 * a.scale * this.unit);
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    this.drawWindsock(rw, view);
  }

  drawWindsock(rw, view) {
    const ctx = this.ctx;
    const px = rw.x + rw.width;
    const pz = rw.z + rw.length / 2 - 40;
    const base = this.project({ x: px, y: 7, z: pz });
    const top = this.project({ x: px, y: 30, z: pz });
    if (!base || !top) return;
    ctx.strokeStyle = "#e8e2d2";
    ctx.lineWidth = Math.max(1, 0.35 * base.scale * this.unit);
    ctx.beginPath();
    ctx.moveTo(base.x, base.y);
    ctx.lineTo(top.x, top.y);
    ctx.stroke();
    const wind = view.route.wind;
    const flap = Math.sin(view.time * 6) * 3 * this.unit;
    const len = Math.max(6, 7 * base.scale * this.unit);
    const dirX = Math.sign(wind.x || 1);
    ctx.fillStyle = "#e4572e";
    ctx.beginPath();
    ctx.moveTo(top.x, top.y - 3 * this.unit);
    ctx.lineTo(top.x + dirX * len, top.y + flap);
    ctx.lineTo(top.x, top.y + 3 * this.unit);
    ctx.closePath();
    ctx.fill();
  }

  drawRing(ring, index, view) {
    const ctx = this.ctx;
    const isNext = index === view.nextRingIndex;
    const centre = this.project(ring);
    if (!centre) return;
    const pulse = isNext ? 1 + Math.sin(view.time * 3.2) * 0.045 : 1;
    const pts = [];
    for (let i = 0; i <= 44; i++) {
      const a = (i / 44) * TAU;
      const s = this.project({
        x: ring.x + Math.cos(a) * ring.radius * pulse,
        y: ring.y + Math.sin(a) * ring.radius * pulse,
        z: ring.z,
      });
      if (s) pts.push(s);
    }
    if (pts.length < 8) return;
    // Beacon pillar so the next ring is findable from far away.
    if (isNext) {
      const foot = this.project({ x: ring.x, y: 0, z: ring.z });
      if (foot) {
        const beamGrad = ctx.createLinearGradient(0, centre.y, 0, foot.y);
        beamGrad.addColorStop(0, "rgba(255,199,80,.2)");
        beamGrad.addColorStop(1, "rgba(255,199,80,0)");
        ctx.fillStyle = beamGrad;
        const bw = Math.max(3, ring.radius * 0.2 * centre.scale * this.unit);
        ctx.fillRect(centre.x - bw / 2, centre.y, bw, foot.y - centre.y);
      }
    }
    const trace = () => {
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    };
    const width = Math.max(2, 1.55 * centre.scale * this.unit);
    trace();
    ctx.strokeStyle = ring.taken ? "rgba(120,220,170,.5)" : isNext ? "rgba(255,170,40,.35)" : "rgba(255,190,80,.22)";
    ctx.lineWidth = width * 3.1;
    ctx.stroke();
    trace();
    ctx.strokeStyle = ring.taken ? "#7ddba8" : isNext ? "#ffc23d" : "rgba(255,205,110,.78)";
    ctx.lineWidth = width;
    ctx.stroke();
    trace();
    ctx.strokeStyle = "rgba(255,250,230,.9)";
    ctx.lineWidth = Math.max(1, width * 0.32);
    ctx.stroke();
    // Envelope glyph floating in the middle of the next ring.
    if (isNext && centre.depth < 900) {
      const ew = Math.max(7, 4.6 * centre.scale * this.unit);
      const bob = Math.sin(view.time * 2.2) * ew * 0.18;
      ctx.fillStyle = "#fff6e3";
      ctx.fillRect(centre.x - ew, centre.y - ew * 0.62 + bob, ew * 2, ew * 1.24);
      ctx.strokeStyle = "#b96a1b";
      ctx.lineWidth = Math.max(1, ew * 0.09);
      ctx.strokeRect(centre.x - ew, centre.y - ew * 0.62 + bob, ew * 2, ew * 1.24);
      ctx.beginPath();
      ctx.moveTo(centre.x - ew, centre.y - ew * 0.62 + bob);
      ctx.lineTo(centre.x, centre.y + ew * 0.18 + bob);
      ctx.lineTo(centre.x + ew, centre.y - ew * 0.62 + bob);
      ctx.stroke();
    }
  }

  drawBirds(view) {
    const ctx = this.ctx;
    ctx.strokeStyle = "rgba(30,50,62,.75)";
    ctx.lineWidth = Math.max(1, 1.6 * this.unit);
    for (let i = 0; i < 9; i++) {
      const bx = view.plane.x + Math.sin(view.time * 0.11 + i * 1.9) * 320 + (i - 4) * 46;
      const by = 190 + Math.sin(view.time * 0.7 + i) * 16 + (i % 3) * 22;
      const bz = view.plane.z - 420 - (i % 4) * 130;
      const s = this.project({ x: bx, y: by, z: bz });
      if (!s) continue;
      const flap = Math.sin(view.time * 7 + i * 1.3) * 5 * this.unit;
      const w = Math.max(3, 3.2 * s.scale * this.unit);
      ctx.beginPath();
      ctx.moveTo(s.x - w, s.y - flap);
      ctx.quadraticCurveTo(s.x - w * 0.4, s.y + 2 * this.unit, s.x, s.y);
      ctx.quadraticCurveTo(s.x + w * 0.4, s.y + 2 * this.unit, s.x + w, s.y - flap);
      ctx.stroke();
    }
  }

  drawParticles(particles) {
    const ctx = this.ctx;
    for (const pt of particles) {
      const s = this.project(pt);
      if (!s) continue;
      const r = Math.max(1, pt.size * s.scale * this.unit);
      ctx.globalAlpha = Math.max(0, Math.min(1, pt.life));
      ctx.fillStyle = pt.colour;
      ctx.beginPath();
      ctx.arc(s.x, s.y, r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // The mail plane from behind: cream fuselage, teal wings, red tail,
  // spinning prop disc and a canvas mail sack lashed behind the cockpit.
  drawPlane(view) {
    const ctx = this.ctx;
    const u = this.unit;
    const plane = view.plane;
    const cx = this.w / 2;
    const cy = this.h * 0.60 - plane.pitch * 60 * u;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(-plane.bank * 0.82);
    const s = u * (view.cameraMode === "chase" ? 1 : 1);
    ctx.scale(s, s);
    // Soft shadow blob is skipped in chase view (the sea is far below);
    // instead a faint prop-wash shimmer behind the tail.
    ctx.fillStyle = "rgba(255,255,255,.10)";
    ctx.beginPath();
    ctx.ellipse(0, 34, 120, 16, 0, 0, TAU);
    ctx.fill();
    // Main wing.
    const wingGrad = ctx.createLinearGradient(-190, 0, 190, 0);
    wingGrad.addColorStop(0, "#0f544f");
    wingGrad.addColorStop(0.5, "#1a8a7d");
    wingGrad.addColorStop(1, "#0f544f");
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(-196, 6);
    ctx.quadraticCurveTo(-120, -16, -34, -12);
    ctx.lineTo(34, -12);
    ctx.quadraticCurveTo(120, -16, 196, 6);
    ctx.quadraticCurveTo(120, 16, 30, 13);
    ctx.lineTo(-30, 13);
    ctx.quadraticCurveTo(-120, 16, -196, 6);
    ctx.fill();
    ctx.fillStyle = "#ffb63d";
    ctx.fillRect(-196, 2, 26, 7);
    ctx.fillRect(170, 2, 26, 7);
    // Aileron hint lines.
    ctx.strokeStyle = "rgba(8,40,38,.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-160, -2); ctx.lineTo(-160, 11);
    ctx.moveTo(160, -2); ctx.lineTo(160, 11);
    ctx.stroke();
    // Tailplane + fin.
    ctx.fillStyle = "#c8402e";
    ctx.beginPath();
    ctx.moveTo(-64, 46);
    ctx.quadraticCurveTo(0, 34, 64, 46);
    ctx.quadraticCurveTo(0, 56, -64, 46);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-5, 52);
    ctx.quadraticCurveTo(-4, 6, 8, -2);
    ctx.quadraticCurveTo(20, 22, 13, 52);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#fff6e3";
    ctx.font = "700 13px Georgia, serif";
    ctx.textAlign = "center";
    ctx.fillText("✉", 4, 34);
    // Fuselage.
    const bodyGrad = ctx.createLinearGradient(-30, 0, 30, 0);
    bodyGrad.addColorStop(0, "#e8dcc0");
    bodyGrad.addColorStop(0.5, "#fff8e6");
    bodyGrad.addColorStop(1, "#d9c9a4");
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.moveTo(0, -64);
    ctx.quadraticCurveTo(27, -44, 26, 4);
    ctx.quadraticCurveTo(24, 44, 9, 58);
    ctx.lineTo(-9, 58);
    ctx.quadraticCurveTo(-24, 44, -26, 4);
    ctx.quadraticCurveTo(-27, -44, 0, -64);
    ctx.fill();
    ctx.fillStyle = "#c8402e";
    ctx.fillRect(-26, 16, 52, 7);
    // Canopy with a glint.
    const canopy = ctx.createLinearGradient(-16, -40, 16, -6);
    canopy.addColorStop(0, "#bfe6f2");
    canopy.addColorStop(0.55, "#5d93ad");
    canopy.addColorStop(1, "#33586e");
    ctx.fillStyle = canopy;
    ctx.beginPath();
    ctx.ellipse(0, -24, 16, 23, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.75)";
    ctx.beginPath();
    ctx.ellipse(-6, -34, 5, 10, -0.4, 0, TAU);
    ctx.fill();
    // Mail sack.
    ctx.fillStyle = "#b98d54";
    ctx.beginPath();
    ctx.ellipse(0, 34, 15, 12, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "#8a6535";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-13, 28); ctx.quadraticCurveTo(0, 36, 13, 28);
    ctx.stroke();
    ctx.fillStyle = "#fff6e3";
    ctx.font = "700 10px Georgia, serif";
    ctx.fillText("MAIL", 0, 38);
    // Floats + struts.
    ctx.strokeStyle = "#5a4632";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-16, 18); ctx.lineTo(-34, 44);
    ctx.moveTo(16, 18); ctx.lineTo(34, 44);
    ctx.stroke();
    ctx.fillStyle = "#14635f";
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.ellipse(side * 38, 50, 9, 26, side * 0.1, 0, TAU);
      ctx.fill();
    }
    // Prop disc at the nose (seen edge-on from behind, a shimmering blur).
    const spin = 0.5 + 0.5 * Math.sin(view.time * 47);
    ctx.fillStyle = `rgba(40,36,30,${0.16 + spin * 0.12})`;
    ctx.beginPath();
    ctx.ellipse(0, -66, 44, 7, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = "#8a6535";
    ctx.beginPath();
    ctx.arc(0, -64, 6, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  drawCockpit(view) {
    const ctx = this.ctx;
    const u = this.unit;
    const plane = view.plane;
    // Nose + prop ahead.
    ctx.save();
    ctx.translate(this.w / 2, this.h * 0.66 - plane.pitch * 40 * u);
    ctx.rotate(-plane.bank * 0.25);
    ctx.scale(u, u);
    const spin = 0.5 + 0.5 * Math.sin(view.time * 47);
    ctx.fillStyle = `rgba(40,36,30,${0.07 + spin * 0.06})`;
    ctx.beginPath();
    ctx.ellipse(0, -58, 112, 112, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = "rgba(60,50,40,.28)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, -58, 112, 112, 0, 0, TAU);
    ctx.stroke();
    const nose = ctx.createLinearGradient(-60, 0, 60, 0);
    nose.addColorStop(0, "#e8dcc0");
    nose.addColorStop(0.5, "#fff8e6");
    nose.addColorStop(1, "#d9c9a4");
    ctx.fillStyle = nose;
    ctx.beginPath();
    ctx.moveTo(-58, 90);
    ctx.quadraticCurveTo(-46, -40, 0, -62);
    ctx.quadraticCurveTo(46, -40, 58, 90);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = "#c8402e";
    ctx.fillRect(-50, 30, 100, 10);
    ctx.restore();
    // Dashboard.
    const dashY = this.h - 168 * u;
    ctx.fillStyle = "#22303a";
    ctx.beginPath();
    ctx.moveTo(0, this.h);
    ctx.lineTo(0, dashY + 44 * u);
    ctx.quadraticCurveTo(this.w / 2, dashY - 36 * u, this.w, dashY + 44 * u);
    ctx.lineTo(this.w, this.h);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = "rgba(255,214,150,.5)";
    ctx.lineWidth = 2 * u;
    ctx.stroke();
    const dials = [
      { label: "KT", value: view.speedKt / 140, text: String(Math.round(view.speedKt)) },
      { label: "ALT", value: (plane.y * 3.28) / 1400, text: String(Math.round(plane.y * 3.28)) },
      { label: "FUEL", value: view.fuel / 100, text: `${Math.round(view.fuel)}%` },
      { label: "HDG", value: ((plane.heading * 180 / Math.PI) % 360) / 360, text: `${Math.round(((plane.heading * 180 / Math.PI) % 360 + 360) % 360)}°` },
    ];
    dials.forEach((dial, i) => {
      const cx = this.w / 2 + (i - 1.5) * 190 * u;
      const cy = dashY + 78 * u;
      const r = 62 * u;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, TAU);
      ctx.fillStyle = "#101c24";
      ctx.fill();
      ctx.strokeStyle = "#c9a86a";
      ctx.lineWidth = 3 * u;
      ctx.stroke();
      for (let tick = 0; tick <= 10; tick++) {
        const a = Math.PI * 0.75 + (tick / 10) * Math.PI * 1.5;
        ctx.strokeStyle = "rgba(255,240,210,.8)";
        ctx.lineWidth = 2 * u;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r * 0.82, cy + Math.sin(a) * r * 0.82);
        ctx.lineTo(cx + Math.cos(a) * r * 0.94, cy + Math.sin(a) * r * 0.94);
        ctx.stroke();
      }
      const na = Math.PI * 0.75 + Math.max(0, Math.min(1, dial.value)) * Math.PI * 1.5;
      ctx.strokeStyle = "#ffb63d";
      ctx.lineWidth = 4 * u;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(na) * r * 0.78, cy + Math.sin(na) * r * 0.78);
      ctx.stroke();
      ctx.fillStyle = "#ffe9bd";
      ctx.font = `700 ${15 * u}px Trebuchet MS, sans-serif`;
      ctx.textAlign = "center";
      ctx.fillText(dial.label, cx, cy + r * 0.52);
      ctx.font = `800 ${19 * u}px Trebuchet MS, sans-serif`;
      ctx.fillText(dial.text, cx, cy - r * 0.34);
    });
    // Windscreen pillars.
    ctx.fillStyle = "rgba(24,38,48,.92)";
    ctx.beginPath();
    ctx.moveTo(0, 0); ctx.lineTo(46 * u, 0); ctx.lineTo(120 * u, dashY); ctx.lineTo(0, dashY + 60 * u);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(this.w, 0); ctx.lineTo(this.w - 46 * u, 0); ctx.lineTo(this.w - 120 * u, dashY); ctx.lineTo(this.w, dashY + 60 * u);
    ctx.closePath(); ctx.fill();
    // Artificial horizon ball in the middle of the panel.
    const hx = this.w / 2;
    const hy = dashY + 30 * u;
    ctx.save();
    ctx.beginPath();
    ctx.arc(hx, hy, 34 * u, 0, TAU);
    ctx.clip();
    ctx.translate(hx, hy);
    ctx.rotate(-plane.bank);
    ctx.fillStyle = "#6fb3d9";
    ctx.fillRect(-60 * u, -60 * u + plane.pitch * 46 * u, 120 * u, 60 * u);
    ctx.fillStyle = "#8a6535";
    ctx.fillRect(-60 * u, plane.pitch * 46 * u, 120 * u, 60 * u);
    ctx.restore();
    ctx.strokeStyle = "#c9a86a";
    ctx.lineWidth = 3 * u;
    ctx.beginPath();
    ctx.arc(hx, hy, 34 * u, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = "#ffb63d";
    ctx.lineWidth = 3 * u;
    ctx.beginPath();
    ctx.moveTo(hx - 24 * u, hy); ctx.lineTo(hx - 7 * u, hy);
    ctx.moveTo(hx + 7 * u, hy); ctx.lineTo(hx + 24 * u, hy);
    ctx.stroke();
  }

  drawObjectiveMarker(view) {
    if (!view.objective || view.screen !== "flying") return;
    const ctx = this.ctx;
    const s = this.project(view.objective);
    const u = this.unit;
    let x;
    let y;
    let angle;
    if (s && s.x > 40 && s.x < this.w - 40 && s.y > 90 && s.y < this.h - 150) return;
    if (s) {
      x = Math.max(56 * u, Math.min(this.w - 56 * u, s.x));
      y = Math.max(120 * u, Math.min(this.h - 190 * u, s.y));
      angle = Math.atan2(s.y - this.h / 2, s.x - this.w / 2);
    } else {
      // Behind us: point to the side the turn is shorter.
      const dx = view.objective.x - view.plane.x;
      const dz = view.objective.z - view.plane.z;
      const bearing = Math.atan2(dx, -dz);
      let diff = bearing - view.plane.heading;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      x = diff > 0 ? this.w - 64 * u : 64 * u;
      y = this.h / 2;
      angle = diff > 0 ? 0 : Math.PI;
    }
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);
    ctx.fillStyle = "rgba(255,182,61,.95)";
    ctx.beginPath();
    ctx.moveTo(20 * u, 0);
    ctx.lineTo(-12 * u, -13 * u);
    ctx.lineTo(-6 * u, 0);
    ctx.lineTo(-12 * u, 13 * u);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawVignette(view) {
    const ctx = this.ctx;
    const grad = ctx.createRadialGradient(this.w / 2, this.h / 2, this.h * 0.42, this.w / 2, this.h / 2, this.h * 0.95);
    grad.addColorStop(0, "rgba(0,0,0,0)");
    grad.addColorStop(1, "rgba(10,20,30,.34)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.w, this.h);
    if (view.speedKt > 105 && view.screen === "flying") {
      ctx.strokeStyle = "rgba(255,255,255,.20)";
      ctx.lineWidth = 2 * this.unit;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU + view.time * 0.4;
        const r0 = this.h * 0.52;
        const r1 = r0 + 70 * this.unit;
        ctx.beginPath();
        ctx.moveTo(this.w / 2 + Math.cos(a) * r0, this.h / 2 + Math.sin(a) * r0);
        ctx.lineTo(this.w / 2 + Math.cos(a) * r1, this.h / 2 + Math.sin(a) * r1);
        ctx.stroke();
      }
    }
  }
}
