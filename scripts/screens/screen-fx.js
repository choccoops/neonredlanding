import { breathe, envelope, flicker, litOutline, seeded } from "./screen-data.js";

/**
 * The effects themselves, drawn with PIXI (Foundry's own copy, read from the global).
 *
 * Each effect is a small scene of its own, w by h pixels, that screens.js paints into a texture and shows
 * on its tile. An effect has: root (a PIXI.Container), update(dt, t) in seconds, and destroy().
 * Lights are added to each other inside an effect; the finished picture sits on the scene like any tile.
 */

const TAU = Math.PI * 2;
const ADD = () => PIXI.BLEND_MODES.ADD;

/* ------------------------------------------ */
/*  Shared pictures, drawn once               */
/* ------------------------------------------ */

const cache = new Map();

function drawn(key, width, height, paint) {
  let texture = cache.get(key);
  if (texture && !texture.destroyed && texture.baseTexture && !texture.baseTexture.destroyed) return texture;
  const el = document.createElement("canvas");
  el.width = width;
  el.height = height;
  paint(el.getContext("2d"), width, height);
  texture = PIXI.Texture.from(el);
  cache.set(key, texture);
  return texture;
}

/** A soft round light. */
const soft = () => drawn("soft", 64, 64, (c) => {
  const g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.25, "rgba(255,255,255,0.55)");
  g.addColorStop(0.6, "rgba(255,255,255,0.12)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g;
  c.fillRect(0, 0, 64, 64);
});

/** A raindrop's streak: bright at the bottom, gone at the top. */
const streak = () => drawn("streak", 4, 64, (c) => {
  const g = c.createLinearGradient(0, 0, 0, 64);
  g.addColorStop(0, "rgba(255,255,255,0)");
  g.addColorStop(0.7, "rgba(255,255,255,0.6)");
  g.addColorStop(1, "rgba(255,255,255,1)");
  c.fillStyle = g;
  c.fillRect(1, 0, 2, 64);
});

/** A ragged cloud: a dozen soft lights overlapping. */
const cloud = (n = 0) => drawn(`cloud${n}`, 256, 128, (c) => {
  const rnd = seeded(77 + n * 13);
  for (let i = 0; i < 14; i++) {
    const x = 50 + rnd() * 156, y = 44 + rnd() * 40, r = 26 + rnd() * 30;
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, "rgba(255,255,255,0.34)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, 256, 128);
  }
});

/** A four-point star. */
const star4 = () => drawn("star4", 96, 96, (c) => {
  c.translate(48, 48);
  for (const [long, wide, alpha] of [[46, 3.2, 1], [30, 6, 0.5]]) {
    c.fillStyle = `rgba(255,255,255,${alpha})`;
    for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.moveTo(0, -long);
      c.quadraticCurveTo(wide * 0.3, -wide * 0.3, wide, 0);
      c.quadraticCurveTo(wide * 0.3, wide * 0.3, 0, wide);
      c.quadraticCurveTo(-wide * 0.3, wide * 0.3, -wide, 0);
      c.quadraticCurveTo(-wide * 0.3, -wide * 0.3, 0, -long);
      c.fill();
      c.rotate(Math.PI / 2);
    }
  }
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 16);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  c.fillStyle = g;
  c.fillRect(-16, -16, 32, 32);
});

/** Where the Moon's seas sit on its face, in disc radii: [x, y, radius, darkness]. */
const MARIA = [
  [-0.38, -0.42, 0.3, 0.2], [-0.05, -0.5, 0.22, 0.17], [0.3, -0.36, 0.24, 0.18], [0.44, -0.05, 0.2, 0.15],
  [-0.5, 0.02, 0.26, 0.19], [-0.3, 0.3, 0.2, 0.13], [0.12, 0.1, 0.17, 0.11], [0.5, 0.3, 0.13, 0.1]
];
const CRATERS = [[-0.1, 0.72, 0.07], [0.36, 0.62, 0.05], [-0.62, 0.5, 0.045], [0.66, -0.42, 0.04], [0.05, -0.12, 0.035]];

/** Paint the Moon's whole face on a canvas of side `size`, the disc of radius r in the middle. */
function paintFace(c, size, r) {
  const m = size / 2;
  c.save();
  c.beginPath();
  c.arc(m, m, r, 0, TAU);
  c.clip();
  const base = c.createRadialGradient(m - r * 0.25, m - r * 0.3, r * 0.1, m, m, r);
  base.addColorStop(0, "#ffffff");
  base.addColorStop(0.7, "#ecebe4");
  base.addColorStop(1, "#c9c8c2");
  c.fillStyle = base;
  c.fillRect(0, 0, size, size);
  for (const [x, y, rad, dark] of MARIA) {
    const g = c.createRadialGradient(m + x * r, m + y * r, 0, m + x * r, m + y * r, rad * r);
    g.addColorStop(0, `rgba(58,62,78,${dark * 2})`);
    g.addColorStop(0.6, `rgba(58,62,78,${dark})`);
    g.addColorStop(1, "rgba(58,62,78,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
  }
  for (const [x, y, rad] of CRATERS) {
    const g = c.createRadialGradient(m + x * r, m + y * r, 0, m + x * r, m + y * r, rad * r * 2.4);
    g.addColorStop(0, "rgba(255,255,255,0.55)");
    g.addColorStop(0.4, "rgba(255,255,255,0.14)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    c.fillStyle = g;
    c.fillRect(0, 0, size, size);
  }
  c.restore();
}

/* ------------------------------------------ */
/*  Helpers                                   */
/* ------------------------------------------ */

function sprite(texture, { tint = 0xffffff, alpha = 1, add = false, anchor = 0.5 } = {}) {
  const s = new PIXI.Sprite(texture);
  s.anchor.set(anchor);
  s.tint = tint;
  s.alpha = alpha;
  if (add) s.blendMode = ADD();
  return s;
}

class Effect {
  constructor(width, height, options, seed) {
    this.w = width;
    this.h = height;
    this.o = options;
    this.rnd = seeded(seed);
    this.seed = seed;
    this.root = new PIXI.Container();
  }

  /** Whether the picture has to be painted again although no time has passed. */
  dirty = true;

  update() {}

  destroy() {
    this.root.destroy({ children: true });
  }
}

/* ------------------------------------------ */
/*  The Moon                                  */
/* ------------------------------------------ */

class MoonFx extends Effect {
  constructor(...args) {
    super(...args);
    const { w, h, o } = this;
    this.r = Math.min(w, h) * 0.3;
    const size = Math.ceil(this.r * 2 + 4);
    this.size = size;

    this.halo = sprite(soft(), { tint: 0xbcd6ff, add: true });
    this.halo.position.set(w / 2, h / 2);
    this.halo.scale.set((this.r * 3.3) / 64);
    this.corona = sprite(soft(), { tint: 0xffffff, add: true });
    this.corona.position.set(w / 2, h / 2);
    this.corona.scale.set((this.r * 2.5) / 64);

    // The whole face, dim: the unlit side by earthshine.
    this.faceCanvas = document.createElement("canvas");
    this.faceCanvas.width = this.faceCanvas.height = size;
    paintFace(this.faceCanvas.getContext("2d"), size, this.r);
    this.dark = sprite(PIXI.Texture.from(this.faceCanvas), { tint: 0x5a6fa8, alpha: 0.16 });
    this.dark.position.set(w / 2, h / 2);

    // The lit part: the face cut to the phase's outline, redrawn when the phase changes.
    this.litCanvas = document.createElement("canvas");
    this.litCanvas.width = this.litCanvas.height = size;
    this.lit = sprite(PIXI.Texture.from(this.litCanvas), { tint: o.tint });
    this.lit.position.set(w / 2, h / 2);

    this.wisps = [];
    const count = Math.round(2 * o.clouds);
    for (let i = 0; i < count; i++) {
      const s = sprite(cloud(i % 3), { tint: 0x141a30, alpha: 0 });
      s.scale.set((w * 0.62) / 256, (h * 0.34) / 128);
      this.wisps.push({ s, at: this.rnd(), pace: 0.012 + this.rnd() * 0.012, y: h * (0.38 + this.rnd() * 0.24), dir: this.rnd() < 0.5 ? 1 : -1 });
    }
    this.root.addChild(this.halo, this.corona, this.dark, this.lit, ...this.wisps.map((x) => x.s));
    this.setPhase({ fraction: 1, waxing: true });
  }

  /** Show a phase: fraction of the disc lit, and which way it's going. */
  setPhase({ fraction, waxing }) {
    this.phase = { fraction, waxing };
    const c = this.litCanvas.getContext("2d");
    const { size, r } = this;
    c.globalCompositeOperation = "source-over";
    c.clearRect(0, 0, size, size);
    if (fraction > 0.004) {
      c.drawImage(this.faceCanvas, 0, 0);
      c.globalCompositeOperation = "destination-in";
      c.beginPath();
      litOutline(fraction, waxing, r, 48).forEach(([x, y], i) => (i ? c.lineTo(size / 2 + x, size / 2 + y) : c.moveTo(size / 2 + x, size / 2 + y)));
      c.closePath();
      c.fillStyle = "#fff";
      c.fill();
      c.globalCompositeOperation = "source-over";
    }
    this.lit.texture.update();
    this.dirty = true;
  }

  update(dt, t) {
    const { fraction } = this.phase;
    const glow = this.o.glow * (0.12 + 0.88 * fraction);
    this.halo.alpha = 0.5 * glow * breathe(t, 0.86, 1, 9);
    this.corona.alpha = 0.36 * glow;
    this.dark.alpha = 0.12 + 0.08 * (1 - fraction);
    for (const wisp of this.wisps) {
      wisp.at = (wisp.at + wisp.pace * dt) % 1;
      const p = wisp.dir > 0 ? wisp.at : 1 - wisp.at;
      wisp.s.position.set(this.w * (0.32 + 0.36 * p), wisp.y);
      wisp.s.alpha = 0.6 * envelope(wisp.at, 0.3);
    }
  }

  destroy() {
    // The two pictures drawn for this Moon alone go with it; the shared ones stay.
    const own = [this.dark.texture, this.lit.texture];
    super.destroy();
    for (const texture of own) texture.destroy(true);
  }
}

/* ------------------------------------------ */
/*  Rain                                      */
/* ------------------------------------------ */

class RainFx extends Effect {
  constructor(...args) {
    super(...args);
    const { w, h, o, rnd } = this;
    const lean = (o.angle * Math.PI) / 180;
    this.dir = { x: Math.sin(lean), y: Math.cos(lean) };
    const count = Math.round(Math.min(900, (o.density * w * h) / 8200));
    this.drops = [];
    for (let i = 0; i < count; i++) {
      const depth = 0.35 + rnd() * 0.65;
      const s = sprite(streak(), { tint: o.color, alpha: o.alpha * (0.25 + 0.6 * depth) * (0.6 + rnd() * 0.4), add: true });
      s.anchor.set(0.5, 1);
      s.rotation = -lean;
      s.scale.set(0.35 + depth * 0.5, (0.5 + depth * 1.3) * (0.7 + rnd() * 0.6));
      this.root.addChild(s);
      this.drops.push({ s, x: rnd() * (w + 200) - 100, y: rnd() * (h + 160), v: (780 + 900 * depth) * o.speed });
    }
  }

  update(dt) {
    const { w, h, dir } = this;
    for (const d of this.drops) {
      d.x += dir.x * d.v * dt;
      d.y += dir.y * d.v * dt;
      if (d.y > h + 150) {
        d.y -= h + 160;
        d.x = this.rnd() * (w + 200) - 100;
      }
      if (d.x > w + 100) d.x -= w + 200;
      else if (d.x < -100) d.x += w + 200;
      d.s.position.set(d.x, d.y);
    }
  }
}

/* ------------------------------------------ */
/*  Haze                                      */
/* ------------------------------------------ */

class HazeFx extends Effect {
  constructor(...args) {
    super(...args);
    const { w, h, o, rnd } = this;
    this.banks = [];
    for (let i = 0; i < Math.round(o.count); i++) {
      const s = sprite(cloud(i % 3), { tint: o.color, alpha: 0 });
      const wide = w * (0.45 + rnd() * 0.45);
      s.scale.set(wide / 256, (h * (0.5 + rnd() * 0.35)) / 128);
      this.root.addChild(s);
      this.banks.push({ s, wide, x: rnd() * (w + wide) - wide / 2, y: h * (0.38 + rnd() * 0.24), v: (6 + rnd() * 14) * (rnd() < 0.5 ? -1 : 1), phase: rnd() * TAU, pace: 0.05 + rnd() * 0.08 });
    }
  }

  update(dt, t) {
    const { w, o } = this;
    for (const b of this.banks) {
      b.x += b.v * o.speed * dt;
      const span = w + b.wide;
      if (b.x > w + b.wide / 2) b.x -= span;
      else if (b.x < -b.wide / 2) b.x += span;
      b.s.position.set(b.x, b.y);
      b.s.alpha = o.alpha * (0.6 + 0.4 * Math.sin(t * b.pace * TAU + b.phase));
    }
  }
}

/* ------------------------------------------ */
/*  AV traffic                                */
/* ------------------------------------------ */

class TrafficFx extends Effect {
  constructor(...args) {
    super(...args);
    this.craft = [];
    for (let i = 0; i < Math.round(this.o.count); i++) {
      const body = sprite(soft(), { tint: this.o.color, add: true });
      const trail = sprite(soft(), { tint: this.o.color, add: true });
      const strobe = sprite(soft(), { tint: this.o.blink, add: true });
      this.root.addChild(trail, body, strobe);
      const c = { body, trail, strobe };
      this.launch(c, this.rnd());
      this.craft.push(c);
    }
  }

  /** Put a craft on a new lane; `at` is how far along it starts. */
  launch(c, at = 0) {
    const { w, h, rnd } = this;
    const dir = rnd() < 0.5 ? 1 : -1;
    const far = rnd();
    c.y0 = h * (0.12 + rnd() * 0.76);
    c.slope = (rnd() - 0.5) * 0.12 * h;
    c.dir = dir;
    c.size = 0.09 + (1 - far) * 0.16;
    c.pace = ((14 + (1 - far) * 60) * this.o.speed) / w;
    c.at = at;
    c.wait = 0;
    c.beat = rnd() * 1.4;
    c.bright = 0.45 + (1 - far) * 0.55;
  }

  update(dt, t) {
    const { w } = this;
    for (const c of this.craft) {
      if (c.wait > 0) {
        c.wait -= dt;
        c.body.alpha = c.trail.alpha = c.strobe.alpha = 0;
        continue;
      }
      c.at += c.pace * dt;
      if (c.at >= 1) {
        this.launch(c, 0);
        c.wait = this.rnd() * 6;
        continue;
      }
      const p = c.dir > 0 ? c.at : 1 - c.at;
      const x = p * w, y = c.y0 + (p - 0.5) * c.slope;
      const fade = envelope(c.at, 0.12) * c.bright;
      c.body.position.set(x, y);
      c.body.scale.set(c.size);
      c.body.alpha = fade;
      c.trail.position.set(x - c.dir * c.size * 46, y);
      c.trail.scale.set(c.size * 3.4, c.size * 0.45);
      c.trail.alpha = fade * 0.35;
      c.strobe.position.set(x + c.dir * c.size * 8, y - c.size * 6);
      c.strobe.scale.set(c.size * 0.8);
      c.strobe.alpha = ((t + c.beat) % 1.4) < 0.12 ? fade : 0;
    }
  }
}

/* ------------------------------------------ */
/*  A stuttering sign                         */
/* ------------------------------------------ */

class NeonFx extends Effect {
  constructor(...args) {
    super(...args);
    const { w, h, o } = this;
    this.glow = sprite(soft(), { tint: o.color, add: true });
    this.glow.position.set(w / 2, h / 2);
    this.glow.scale.set(w / 64, h / 64);
    this.core = sprite(soft(), { tint: 0xffffff, add: true });
    this.core.position.set(w / 2, h / 2);
    this.core.scale.set((w * 0.55) / 64, (h * 0.55) / 64);
    this.root.addChild(this.glow, this.core);
  }

  update(dt, t) {
    const f = flicker(t, this.seed, this.o.rate);
    this.glow.alpha = this.o.alpha * f;
    this.core.alpha = this.o.alpha * 0.22 * f * f;
  }
}

/* ------------------------------------------ */
/*  A breathing glow                          */
/* ------------------------------------------ */

class PulseFx extends Effect {
  constructor(...args) {
    super(...args);
    const { w, h, o } = this;
    if (o.shape === "image") {
      this.glow = sprite(PIXI.Texture.from(o.src), { add: false });
      this.glow.position.set(w / 2, h / 2);
      this.fit();
      const base = this.glow.texture.baseTexture;
      if (!base.valid) base.once("loaded", () => { if (!this.root.destroyed) { this.fit(); this.dirty = true; } });
    } else if (o.shape === "star") {
      this.glow = sprite(star4(), { tint: o.color, add: true });
      this.glow.position.set(w / 2, h / 2);
    } else {
      this.glow = sprite(soft(), { tint: o.color, add: true });
      this.glow.position.set(w / 2, h / 2);
      this.glow.scale.set(w / 64, h / 64);
    }
    this.root.addChild(this.glow);
  }

  fit() {
    this.glow.width = this.w;
    this.glow.height = this.h;
  }

  update(dt, t) {
    const { o } = this;
    const b = breathe(t, o.min, o.max, o.period);
    this.glow.alpha = b;
    if (o.shape === "star") {
      const size = (Math.min(this.w, this.h) / 96) * (0.55 + 0.45 * b);
      this.glow.scale.set(size);
      this.glow.rotation = Math.sin(t * 0.35) * 0.12;
    }
  }
}

/* ------------------------------------------ */
/*  Stars                                     */
/* ------------------------------------------ */

class StarsFx extends Effect {
  constructor(...args) {
    super(...args);
    const { w, h, o, rnd } = this;
    this.stars = [];
    const count = Math.round(Math.min(600, (o.density * w * h) / 5200));
    for (let i = 0; i < count; i++) {
      const big = rnd() < 0.12;
      // More stars high in the frame, thinning toward the skyline's glow at the bottom.
      const y = h * Math.pow(rnd(), 1.5) * 0.96;
      const s = sprite(soft(), { tint: o.color, add: true });
      s.position.set(rnd() * w, y);
      s.scale.set((big ? 7 + rnd() * 5 : 2.5 + rnd() * 3) / 64);
      this.root.addChild(s);
      this.stars.push({ s, base: (big ? 0.75 : 0.3 + rnd() * 0.4) * (1 - 0.6 * (y / h)), pace: 0.15 + rnd() * 0.7, phase: rnd() * TAU, depth: big ? 0.45 : 0.3 });
    }
    this.shot = sprite(streak(), { tint: 0xffffff, add: true, alpha: 0 });
    this.shot.anchor.set(0.5, 1);
    this.root.addChild(this.shot);
    this.next = 8 + rnd() * 25;
    this.flight = null;
  }

  update(dt, t) {
    for (const st of this.stars) st.s.alpha = st.base * (1 - st.depth + st.depth * Math.sin(t * st.pace * TAU + st.phase));
    if (!this.o.shooting) return;
    if (this.flight) {
      const f = this.flight;
      f.at += dt / f.time;
      if (f.at >= 1) {
        this.flight = null;
        this.shot.alpha = 0;
      } else {
        this.shot.position.set(f.x + f.dx * f.at, f.y + f.dy * f.at);
        this.shot.alpha = 0.8 * envelope(f.at, 0.3);
      }
    } else if ((this.next -= dt) <= 0) {
      const { w, h, rnd } = this;
      const angle = (rnd() < 0.5 ? 1 : -1) * (0.9 + rnd() * 0.5);
      const reach = Math.min(w, h) * (0.3 + rnd() * 0.3);
      this.flight = { at: 0, time: 0.6 + rnd() * 0.5, x: w * (0.2 + rnd() * 0.6), y: h * (0.05 + rnd() * 0.3), dx: Math.sin(angle) * reach, dy: Math.cos(angle) * reach };
      this.shot.rotation = -angle;
      this.shot.scale.set(0.7, reach / 150);
      this.next = (20 + rnd() * 50) / this.o.shooting;
    }
  }
}

/* ------------------------------------------ */
/*  Embers                                    */
/* ------------------------------------------ */

class SparksFx extends Effect {
  constructor(...args) {
    super(...args);
    const { w, h, o, rnd } = this;
    this.fire = sprite(soft(), { tint: o.color, add: true });
    this.fire.position.set(w / 2, h * 0.96);
    this.fire.scale.set((w * 0.95) / 64, (h * 0.5) / 64);
    this.root.addChild(this.fire);
    this.embers = [];
    for (let i = 0; i < Math.round(o.count); i++) {
      const s = sprite(soft(), { tint: i % 4 ? o.color : 0xffe9a8, add: true });
      this.root.addChild(s);
      const e = { s };
      this.spawn(e);
      e.age = rnd() * e.life;
      this.embers.push(e);
    }
  }

  spawn(e) {
    const { w, h, rnd } = this;
    e.x = w * (0.36 + rnd() * 0.28);
    e.y = h * (0.9 + rnd() * 0.08);
    e.vy = -h * (0.22 + rnd() * 0.3);
    e.sway = w * (0.02 + rnd() * 0.07);
    e.pace = 0.6 + rnd() * 1.4;
    e.phase = rnd() * TAU;
    e.life = 1.6 + rnd() * 1.8;
    e.size = (2.5 + rnd() * 4) / 64;
    e.age = 0;
  }

  update(dt, t) {
    this.fire.alpha = 0.3 * this.o.glow * (0.7 + 0.3 * flicker(t, this.seed, 1.6));
    for (const e of this.embers) {
      e.age += dt;
      if (e.age >= e.life) this.spawn(e);
      const p = e.age / e.life;
      e.s.position.set(e.x + Math.sin(e.age * e.pace * TAU + e.phase) * e.sway * p, e.y + e.vy * e.age * (1 - 0.25 * p));
      e.s.scale.set(e.size * (1 - 0.5 * p));
      e.s.alpha = envelope(p, 0.15) * 0.9;
    }
  }
}

/* ------------------------------------------ */
/*  Steam                                     */
/* ------------------------------------------ */

class SteamFx extends Effect {
  constructor(...args) {
    super(...args);
    const { o, rnd } = this;
    this.puffs = [];
    for (let i = 0; i < Math.round(o.count); i++) {
      const s = sprite(cloud(i % 3), { tint: o.color, alpha: 0 });
      this.root.addChild(s);
      const p = { s };
      this.spawn(p);
      p.age = rnd() * p.life;
      this.puffs.push(p);
    }
  }

  spawn(p) {
    const { w, h, rnd } = this;
    p.x = w * (0.42 + rnd() * 0.16);
    p.drift = w * (rnd() - 0.4) * 0.22;
    p.rise = h * (0.5 + rnd() * 0.22);
    p.life = 5 + rnd() * 5;
    p.grow = 0.7 + rnd() * 0.5;
    p.turn = (rnd() - 0.5) * 0.5;
    p.age = 0;
  }

  update(dt) {
    const { w, h, o } = this;
    for (const p of this.puffs) {
      p.age += dt;
      if (p.age >= p.life) this.spawn(p);
      const k = p.age / p.life;
      p.s.position.set(p.x + p.drift * k, h * 0.84 - p.rise * k);
      const wide = w * (0.28 + 0.5 * k) * p.grow;
      p.s.scale.set(wide / 256, (wide * 0.62) / 128);
      p.s.rotation = p.turn * k;
      p.s.alpha = o.alpha * envelope(k, 0.3);
    }
  }
}

/* ------------------------------------------ */
/*  Glints on water                           */
/* ------------------------------------------ */

class GlintsFx extends Effect {
  constructor(...args) {
    super(...args);
    const { w, h, o, rnd } = this;
    this.glints = [];
    for (let i = 0; i < Math.round(o.count); i++) {
      const s = sprite(soft(), { tint: i % 3 ? o.color : 0xffffff, add: true });
      const y = 0.1 + rnd() * 0.8;
      s.position.set(w * (0.06 + rnd() * 0.88), h * y);
      // Longer and flatter toward the viewer (the bottom of the frame).
      s.scale.set((14 + 36 * y + rnd() * 16) / 64, (2 + 2.5 * y) / 64);
      this.root.addChild(s);
      this.glints.push({ s, x: s.x, pace: 0.12 + rnd() * 0.5, phase: rnd() * TAU, slide: (rnd() - 0.5) * 10, edge: envelope(y, 0.2) * envelope((s.x / w), 0.1) });
    }
  }

  update(dt, t) {
    for (const g of this.glints) {
      const wave = Math.sin(t * g.pace * TAU + g.phase);
      g.s.alpha = Math.max(0, wave) ** 2 * 0.75 * g.edge;
      g.s.x = g.x + wave * g.slide;
    }
  }
}

/* ------------------------------------------ */

const EFFECTS = { moon: MoonFx, rain: RainFx, haze: HazeFx, traffic: TrafficFx, neon: NeonFx, pulse: PulseFx, stars: StarsFx, sparks: SparksFx, steam: SteamFx, glints: GlintsFx };

/**
 * Build an effect.
 * @param {object} fx - a normalized effect (normalizeFx)
 * @param {number} width - of the picture it's painted into
 * @param {number} height
 * @param {number} seed - lays the effect out; the same seed, the same layout
 */
export function createEffect(fx, width, height, seed = 1) {
  const Type = EFFECTS[fx?.type];
  return Type ? new Type(width, height, fx, seed) : null;
}
