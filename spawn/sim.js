export const PLAY_W = 28;
export const PLAY_H = 16;
export const HALF_W = PLAY_W / 2;
export const HALF_H = PLAY_H / 2;
export const SCROLL_SPEED = 11;
export const LEVEL_LENGTH = 680;
export const MAX_SHIELDS = 3;

export const MAX_PBULLETS = 36;
export const MAX_EBULLETS = 32;
export const MAX_DARTS = 18;
export const MAX_CRUISERS = 8;
export const MAX_TURRETS = 6;
export const MAX_SPARKS = 64;
export const MAX_RINGS = 10;
export const TERRAIN_COLS = 26;

export const COL_CYAN = [0.78, 0.16, 200];
export const COL_MAGENTA = [0.72, 0.18, 305];
export const COL_YELLOW = [0.90, 0.15, 92];
export const COL_ORANGE = [0.76, 0.18, 52];
export const COL_RED = [0.66, 0.22, 18];

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(x, min, max) {
  if (x <= min) return 0;
  if (x >= max) return 1;
  const t = (x - min) / (max - min);
  return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function damp(a, b, lambda, dt) {
  return a + (b - a) * (1 - Math.exp(-lambda * dt));
}

export function levelProfile(x) {
  if (x < 95 || x > LEVEL_LENGTH - 52) {
    return { topY: HALF_H + 5, botY: -HALF_H - 5, active: false };
  }
  const enter = smoothstep(x, 95, 145);
  const exit = 1 - smoothstep(x, LEVEL_LENGTH - 96, LEVEL_LENGTH - 52);
  const env = Math.min(enter, exit);
  const center = Math.sin(x * 0.024) * 2.1 + Math.sin(x * 0.055) * 0.7;
  const gap = lerp(13.5, 8.2, env) + Math.cos(x * 0.038) * 1.0;
  const bumpTop = Math.sin(x * 0.22) * 0.35 + Math.cos(x * 0.47) * 0.2;
  const bumpBot = Math.cos(x * 0.19) * 0.35 + Math.sin(x * 0.43) * 0.2;
  const topY = clamp(center + gap / 2 + bumpTop, 1.2, HALF_H + 3.5);
  const botY = clamp(center - gap / 2 + bumpBot, -HALF_H - 3.5, -1.2);
  return { topY, botY, active: env > 0.12 };
}

export function buildWaveSchedule() {
  return [
    { dist: 16, kind: "darts", count: 4, y: 2.2, amp: 1.9, freq: 2.6 },
    { dist: 48, kind: "darts", count: 5, y: -2.0, amp: 2.1, freq: 2.7 },
    { dist: 80, kind: "darts", count: 5, y: 0.4, amp: 2.6, freq: 2.8 },

    { dist: 118, kind: "cruiser", y: 1.5 },
    { dist: 152, kind: "darts", count: 5, y: -1.2, amp: 2.0, freq: 3.0 },
    { dist: 188, kind: "cruiser", y: -1.6 },
    { dist: 215, kind: "turret", onTop: false },
    { dist: 235, kind: "darts", count: 5, y: 1.4, amp: 1.8, freq: 3.1 },
    { dist: 272, kind: "turret", onTop: true },
    { dist: 282, kind: "cruiser", y: 0.2 },

    { dist: 320, kind: "darts", count: 6, y: 0, amp: 2.0, freq: 3.2 },
    { dist: 355, kind: "turret", onTop: false },
    { dist: 372, kind: "cruiser", y: 2.0 },
    { dist: 398, kind: "turret", onTop: true },
    { dist: 416, kind: "darts", count: 5, y: -1.0, amp: 1.9, freq: 3.2 },
    { dist: 448, kind: "cruiser", y: -1.8 },
    { dist: 456, kind: "cruiser", y: 1.8 },
    { dist: 488, kind: "turret", onTop: false },

    { dist: 518, kind: "darts", count: 6, y: 2.4, amp: 2.1, freq: 3.3 },
    { dist: 540, kind: "darts", count: 6, y: -2.4, amp: 2.1, freq: 3.3 },
    { dist: 572, kind: "turret", onTop: true },
    { dist: 584, kind: "cruiser", y: 0 },
    { dist: 612, kind: "cruiser", y: 2.5 },
    { dist: 616, kind: "cruiser", y: -2.5 },
  ];
}

export function createSim() {
  const mkPool = (n, fn) => Array.from({ length: n }, fn);
  return {
    phase: "title", // title | playing | paused | won | over
    worldDist: 0,
    stageTime: 0,
    animTime: 0,
    score: 0,
    best: 0,
    shields: MAX_SHIELDS,
    invulnTimer: 0,
    fireCooldown: 0,
    comboCount: 0,
    comboTimer: 0,
    shake: 0,
    px: -8.5,
    py: 0,
    pvx: 0,
    pvy: 0,
    roll: 0,
    pitch: 0,
    nextWaveIndex: 0,
    waves: buildWaveSchedule(),
    pBullets: mkPool(MAX_PBULLETS, () => ({ active: false, x: 0, y: 0, vx: 38 })),
    eBullets: mkPool(MAX_EBULLETS, () => ({ active: false, x: 0, y: 0, vx: 0, vy: 0 })),
    darts: mkPool(MAX_DARTS, () => ({ active: false, x: 0, y: 0, baseY: 0, age: 0, hp: 1, amp: 2, freq: 2.8, phase: 0, speed: 11.2, roll: 0 })),
    cruisers: mkPool(MAX_CRUISERS, () => ({ active: false, x: 0, y: 0, baseY: 0, age: 0, hp: 3, fireTimer: 1.15, speed: 6.2, spin: 0 })),
    turrets: mkPool(MAX_TURRETS, () => ({ active: false, x: 0, y: 0, worldX: 0, hp: 2, fireTimer: 1.0, onTop: false })),
    sparks: mkPool(MAX_SPARKS, () => ({ active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, age: 0, life: 0.4, color: COL_YELLOW })),
    rings: mkPool(MAX_RINGS, () => ({ active: false, x: 0, y: 0, age: 0, maxAge: 0.34, maxScale: 3.2, scale: 0.5, color: COL_YELLOW })),
    sparkCursor: 0,
    events: [],
  };
}

function burst(s, x, y, colors, count = 12, ringScale = 3.0) {
  for (let i = 0; i < count; i++) {
    const p = s.sparks[s.sparkCursor];
    s.sparkCursor = (s.sparkCursor + 1) % MAX_SPARKS;
    const a = Math.random() * Math.PI * 2;
    const spd = 2.5 + Math.random() * 10;
    p.active = true;
    p.x = x; p.y = y; p.z = (Math.random() - 0.5) * 0.5;
    p.vx = Math.cos(a) * spd; p.vy = Math.sin(a) * spd; p.vz = (Math.random() - 0.5) * 3;
    p.age = 0; p.life = 0.28 + Math.random() * 0.34;
    p.color = colors[i % colors.length];
  }
  const r = s.rings.find((item) => !item.active);
  if (r) {
    r.active = true; r.x = x; r.y = y; r.age = 0; r.maxAge = 0.34; r.maxScale = ringScale; r.scale = 0.5; r.color = colors[0];
  }
}

function spawnEBullet(s, x, y, tx, ty, speed = 9.2) {
  const b = s.eBullets.find((item) => !item.active);
  if (!b) return;
  const dx = tx - x;
  const dy = ty - y;
  const len = Math.hypot(dx, dy) || 1;
  b.active = true; b.x = x; b.y = y;
  b.vx = (dx / len) * speed; b.vy = (dy / len) * speed;
}

function triggerWave(s, w) {
  const spawnX = HALF_W + 2.2;
  if (w.kind === "darts") {
    for (let i = 0; i < w.count; i++) {
      const e = s.darts.find((d) => !d.active);
      if (!e) break;
      e.active = true; e.x = spawnX + i * 2.1; e.y = w.y; e.baseY = w.y;
      e.age = 0; e.hp = 1; e.amp = w.amp; e.freq = w.freq; e.phase = i * 0.55; e.speed = 11.2; e.roll = 0;
    }
  } else if (w.kind === "cruiser") {
    const e = s.cruisers.find((c) => !c.active);
    if (!e) return;
    const prof = levelProfile(s.worldDist + spawnX);
    const safeY = clamp(w.y, prof.botY + 2.0, prof.topY - 2.0);
    e.active = true; e.x = spawnX; e.y = safeY; e.baseY = safeY; e.age = 0; e.hp = 3; e.fireTimer = 1.15; e.speed = 6.2; e.spin = 0;
  } else if (w.kind === "turret") {
    const wx = s.worldDist + spawnX;
    const prof = levelProfile(wx);
    if (!prof.active) return;
    const e = s.turrets.find((t) => !t.active);
    if (!e) return;
    e.active = true; e.worldX = wx; e.x = spawnX; e.y = w.onTop ? prof.topY - 0.35 : prof.botY + 0.35;
    e.hp = 2; e.fireTimer = 1.0; e.onTop = w.onTop;
  }
}

export function resetSim(s, phase = "playing") {
  s.phase = phase;
  s.worldDist = 0; s.stageTime = 0; s.score = 0; s.shields = MAX_SHIELDS;
  s.invulnTimer = 0; s.fireCooldown = 0; s.comboCount = 0; s.comboTimer = 0; s.shake = 0;
  s.px = -8.5; s.py = 0; s.pvx = 0; s.pvy = 0; s.roll = 0; s.pitch = 0;
  s.nextWaveIndex = 0;
  for (const b of s.pBullets) b.active = false;
  for (const b of s.eBullets) b.active = false;
  for (const d of s.darts) d.active = false;
  for (const c of s.cruisers) c.active = false;
  for (const t of s.turrets) t.active = false;
  for (const p of s.sparks) p.active = false;
  for (const r of s.rings) r.active = false;
  if (phase === "playing") s.events.push({ type: "start" });
}

function hurtPlayer(s) {
  if (s.invulnTimer > 0 || s.phase !== "playing") return;
  s.shields -= 1;
  s.invulnTimer = 1.45;
  s.shake = s.shields <= 0 ? 0.7 : 0.42;
  burst(s, s.px, s.py, [COL_CYAN, COL_ORANGE, COL_YELLOW, COL_RED], s.shields <= 0 ? 22 : 12, s.shields <= 0 ? 5.0 : 3.2);
  s.events.push({ type: s.shields <= 0 ? "die" : "hurt" });
  if (s.shields <= 0) s.phase = "over";
}

function hitCheck(s, e, radius, isCruiser) {
  for (const b of s.pBullets) {
    if (!b.active) continue;
    if (Math.abs(b.x - e.x) < radius + 0.55 && Math.abs(b.y - e.y) < radius + 0.35) {
      b.active = false;
      e.hp -= 1;
      if (e.hp <= 0) {
        e.active = false;
        s.comboCount = Math.min(8, s.comboCount + 1);
        s.comboTimer = 1.1;
        s.shake = Math.max(s.shake, isCruiser ? 0.16 : 0.07);
        burst(s, e.x, e.y, isCruiser ? [COL_ORANGE, COL_YELLOW, COL_RED, COL_MAGENTA] : [COL_MAGENTA, COL_CYAN, COL_YELLOW], isCruiser ? 16 : 10, isCruiser ? 3.8 : 2.5);
        s.events.push({ type: "kill", combo: s.comboCount, big: isCruiser });
        return true;
      }
      s.events.push({ type: "hit" });
    }
  }
  return false;
}

export function stepSim(s, dt, input) {
  s.events.length = 0;
  const cdt = Math.min(dt, 0.05);
  if (s.phase !== "paused") s.animTime += cdt;
  s.shake = Math.max(0, s.shake - cdt);

  if (s.phase !== "paused") {
    for (const p of s.sparks) {
      if (!p.active) continue;
      p.age += cdt;
      if (p.age >= p.life) { p.active = false; continue; }
      p.x += p.vx * cdt; p.y += p.vy * cdt; p.z += p.vz * cdt;
    }
    for (const r of s.rings) {
      if (!r.active) continue;
      r.age += cdt;
      if (r.age >= r.maxAge) { r.active = false; continue; }
      r.scale = 0.5 + (r.age / r.maxAge) * r.maxScale;
    }
  }

  if (s.phase !== "playing") {
    if (s.phase === "title") {
      s.py = Math.sin(s.animTime * 2.1) * 0.55;
      s.roll = Math.sin(s.animTime * 2.1) * 0.2;
      s.pitch = 0;
    }
    return;
  }

  s.stageTime += cdt;
  s.worldDist += SCROLL_SPEED * cdt;
  s.score = Math.min(100, (s.worldDist / LEVEL_LENGTH) * 100);
  if (s.score > s.best) s.best = s.score;
  if (s.invulnTimer > 0) s.invulnTimer = Math.max(0, s.invulnTimer - cdt);
  if (s.comboTimer > 0) {
    s.comboTimer -= cdt;
    if (s.comboTimer <= 0) s.comboCount = 0;
  }

  const speed = 13.8;
  if (input.mx !== 0 || input.my !== 0) {
    const len = Math.hypot(input.mx, input.my) || 1;
    s.pvx = (input.mx / len) * speed;
    s.pvy = (input.my / len) * speed;
    s.px = clamp(s.px + s.pvx * cdt, -HALF_W + 1.8, HALF_W - 2.2);
    s.py = clamp(s.py + s.pvy * cdt, -HALF_H + 1.1, HALF_H - 1.7);
  } else if (input.targetX !== undefined && input.targetY !== undefined) {
    const tx = clamp(input.targetX, -HALF_W + 1.8, HALF_W - 2.2);
    const ty = clamp(input.targetY, -HALF_H + 1.1, HALF_H - 1.7);
    const nx = damp(s.px, tx, 16, cdt);
    const ny = damp(s.py, ty, 16, cdt);
    s.pvx = cdt > 0 ? (nx - s.px) / cdt : 0;
    s.pvy = cdt > 0 ? (ny - s.py) / cdt : 0;
    s.px = nx; s.py = ny;
  } else {
    s.pvx = 0; s.pvy = 0;
  }
  s.roll = damp(s.roll, -s.pvy * 0.055, 11, cdt);
  s.pitch = damp(s.pitch, s.pvy * 0.014, 11, cdt);

  s.fireCooldown = Math.max(0, s.fireCooldown - cdt);
  if (input.fire && s.fireCooldown <= 0) {
    s.fireCooldown = 0.135;
    let fired = 0;
    for (const oy of [0.22, -0.22]) {
      const b = s.pBullets.find((item) => !item.active);
      if (b) { b.active = true; b.x = s.px + 1.45; b.y = s.py + oy; fired++; }
    }
    if (fired > 0) s.events.push({ type: "fire" });
  }

  const profAtPlayer = levelProfile(s.worldDist + s.px);
  if (s.py + 0.52 > profAtPlayer.topY || s.py - 0.52 < profAtPlayer.botY) {
    s.py = clamp(s.py, profAtPlayer.botY + 1.1, profAtPlayer.topY - 1.1);
    hurtPlayer(s);
    if (s.phase !== "playing") return;
  }

  while (s.nextWaveIndex < s.waves.length && s.worldDist >= s.waves[s.nextWaveIndex].dist) {
    triggerWave(s, s.waves[s.nextWaveIndex]);
    s.nextWaveIndex += 1;
  }

  const gateX = LEVEL_LENGTH - s.worldDist;
  if (gateX < HALF_W + 8 && s.px >= gateX - 1.4 && Math.abs(s.py) < 4.8) {
    s.score = 100;
    if (s.best < 100) s.best = 100;
    s.phase = "won";
    s.shake = 0.35;
    burst(s, gateX, s.py, [COL_CYAN, COL_MAGENTA, COL_YELLOW], 24, 6.0);
    s.events.push({ type: "win" });
    return;
  }

  for (const b of s.pBullets) {
    if (!b.active) continue;
    b.x += b.vx * cdt;
    const prof = levelProfile(s.worldDist + b.x);
    if (b.x > HALF_W + 2 || b.y > prof.topY || b.y < prof.botY) b.active = false;
  }

  for (const e of s.darts) {
    if (!e.active) continue;
    e.age += cdt;
    e.x -= e.speed * cdt;
    e.y = e.baseY + Math.sin(e.age * e.freq + e.phase) * e.amp;
    e.roll = Math.cos(e.age * e.freq + e.phase) * 0.55;
    if (hitCheck(s, e, 0.72, false)) continue;
    if (Math.hypot(e.x - s.px, e.y - s.py) < 1.37) { e.active = false; hurtPlayer(s); if (s.phase !== "playing") return; }
    if (e.x < -HALF_W - 4) e.active = false;
  }

  for (const e of s.cruisers) {
    if (!e.active) continue;
    e.age += cdt;
    const slow = e.x < 9.5 && e.x > 2.5 ? 0.36 : 1.0;
    e.x -= e.speed * slow * cdt;
    e.y = e.baseY + Math.sin(e.age * 1.8) * 0.8;
    e.spin += cdt * 2.2;
    e.fireTimer -= cdt;
    if (e.fireTimer <= 0 && e.x < HALF_W - 1 && e.x > s.px + 2) {
      e.fireTimer = 1.65;
      spawnEBullet(s, e.x - 0.6, e.y, s.px, s.py, 9.2);
      s.events.push({ type: "efire" });
    }
    if (hitCheck(s, e, 1.05, true)) continue;
    if (Math.hypot(e.x - s.px, e.y - s.py) < 1.7) { e.active = false; hurtPlayer(s); if (s.phase !== "playing") return; }
    if (e.x < -HALF_W - 4) e.active = false;
  }

  for (const e of s.turrets) {
    if (!e.active) continue;
    e.x = e.worldX - s.worldDist;
    e.fireTimer -= cdt;
    if (e.fireTimer <= 0 && e.x < HALF_W - 0.8 && e.x > -HALF_W + 2) {
      e.fireTimer = 1.85;
      spawnEBullet(s, e.x, e.y + (e.onTop ? -0.4 : 0.4), s.px, s.py, 8.8);
      s.events.push({ type: "efire" });
    }
    if (hitCheck(s, e, 0.78, false)) continue;
    if (Math.hypot(e.x - s.px, e.y - s.py) < 1.43) { e.active = false; hurtPlayer(s); if (s.phase !== "playing") return; }
    if (e.x < -HALF_W - 4) e.active = false;
  }

  for (const b of s.eBullets) {
    if (!b.active) continue;
    b.x += b.vx * cdt; b.y += b.vy * cdt;
    if (Math.hypot(b.x - s.px, b.y - s.py) < 0.85) {
      b.active = false;
      hurtPlayer(s);
      if (s.phase !== "playing") return;
      continue;
    }
    if (b.x < -HALF_W - 2 || b.x > HALF_W + 2 || Math.abs(b.y) > HALF_H + 2) b.active = false;
  }
}
