import {
  COL_CYAN,
  COL_MAGENTA,
  HALF_H,
  HALF_W,
  LEVEL_LENGTH,
  MAX_SHIELDS,
  PLAY_H,
  PLAY_W,
  TERRAIN_COLS,
  createSim,
  levelProfile,
  resetSim,
  stepSim,
} from "./sim.js";

room.solo = true;

// Uniform: [scrollOffset, shipX, shipY, shakeFlash]
const envParams = new Float32Array([0.0, -8.5, 0.0, 0.0]);

export const buffers = {
  envParams,
};

export const shader = `
struct Lit {
  color: vec3f,
  at: vec3f,
  normal: vec3f,
  roughness: f32,
  metalness: f32,
  emissive: vec3f,
}

var<uniform> envParams: vec4f;

fn lit(s: Lit) -> vec4f {
  let n = normalize(s.normal);
  let sunDir = normalize(vec3f(0.45, 0.62, 0.78));
  let rimMag = normalize(vec3f(-0.7, -0.5, 0.6));
  let rimCyn = normalize(vec3f(0.4, -0.7, 0.5));
  let viewDir = normalize(mainCamera.at - s.at);

  let hemi = mix(vec3f(0.08, 0.07, 0.16), vec3f(0.24, 0.28, 0.42), n.y * 0.5 + 0.5);
  let ndl = max(dot(n, sunDir), 0.0);
  let halfVec = normalize(sunDir + viewDir);
  let specPow = mix(92.0, 14.0, clamp(s.roughness, 0.05, 1.0));
  let spec = pow(max(dot(n, halfVec), 0.0), specPow) * mix(0.25, 0.9, s.metalness);

  let rim = vec3f(0.32, 0.16, 0.46) * max(dot(n, rimMag), 0.0)
    + vec3f(0.12, 0.34, 0.38) * max(dot(n, rimCyn), 0.0);

  // Dynamic ship thruster & laser glow on nearby cavern rock
  let shipPos = vec3f(envParams.y, envParams.z, 0.5);
  let toShip = shipPos - s.at;
  let dist = length(toShip);
  let shipGlow = vec3f(0.24, 0.58, 0.85) / (1.0 + dist * dist * 0.12) * 0.65;

  let color = s.color * (hemi + vec3f(1.08, 1.04, 1.0) * ndl + rim + shipGlow)
    + vec3f(0.95, 0.98, 1.0) * spec * (0.3 + ndl * 0.7)
    + s.emissive;
  return vec4f(color, 1.0);
}

fn post(c: vec3f, uv: vec2f) -> vec3f {
  // Rich scrolling prism nebula skybox where scene depth is background
  let d = depth(uv);
  var outCol = c;
  if (d > 140.0 || length(c) < 0.002) {
    let sx = uv.x + envParams.x * 0.025;
    let sky = mix(vec3f(0.025, 0.032, 0.075), vec3f(0.018, 0.042, 0.068), uv.y);
    let n1 = sin(sx * 9.0 + uv.y * 4.0) * 0.5 + 0.5;
    let n2 = cos(sx * 6.0 - uv.y * 7.0) * 0.5 + 0.5;
    let neb = vec3f(0.11, 0.03, 0.16) * pow(n1, 3.0) + vec3f(0.02, 0.11, 0.14) * pow(n2, 3.0);

    // Procedural parallax starfield
    let cell = floor(vec2f(sx * 95.0, uv.y * 55.0));
    let h = hash(u32(cell.x) + 17u, u32(cell.y) + 53u);
    let f = fract(vec2f(sx * 95.0, uv.y * 55.0)) - vec2f(0.5);
    let star = select(0.0, smoothstep(0.18, 0.02, length(f)), h.x > 0.955);
    let starTint = mix(vec3f(0.7, 0.9, 1.0), vec3f(1.0, 0.85, 0.6), h.y);
    outCol = sky + neb + starTint * star * 0.9;
  }
  let v = 1.0 - smoothstep(0.55, 1.05, length(uv - vec2f(0.5))) * 0.25;
  return (outCol / (vec3f(1.0) + outCol * 0.28)) * v;
}
`;

// Camera facing -Z along the 2.5D play plane (Z = 0)
const camThing = spawn({ camera: 0.76, at: [1, 0, 0, 24], rotation: [0, 0, 0] });
const ctrlThing = spawn({ controls: {} });

const sim = createSim();

// Scene things
const shipThing = spawn({ ship: true, at: [1, -8.5, 0, 0], size: [1, 1, 1], rotation: [0, 0, 0] });
const planetThing = spawn({ planet: true, at: [1, 15, 3.8, -30], size: [1, 1, 1], rotation: [0, 0, 0] });
const gateThing = spawn({ gate: true, at: [1, 0, -90, 0], size: [1, 1, 1], rotation: [0, 0, 0] });

const topPillars = Array.from({ length: TERRAIN_COLS }, () =>
  spawn({ pillar: true, at: [1, 0, 40, 0], size: [1, 1, 1], rotation: [0, 0, Math.PI], color: COL_CYAN }),
);
const botPillars = Array.from({ length: TERRAIN_COLS }, () =>
  spawn({ pillar: true, at: [1, 0, -40, 0], size: [1, 1, 1], rotation: [0, 0, 0], color: COL_MAGENTA }),
);

const pBulletThings = sim.pBullets.map(() => spawn({ laser: true, at: [1, 0, -90, 0], size: [1, 1, 1] }));
const eBulletThings = sim.eBullets.map(() => spawn({ orb: true, at: [1, 0, -90, 0], size: [1, 1, 1] }));
const dartThings = sim.darts.map(() => spawn({ dart: true, at: [1, 0, -90, 0], size: [1, 1, 1], rotation: [0, 0, 0] }));
const cruiserThings = sim.cruisers.map(() => spawn({ cruiser: true, at: [1, 0, -90, 0], size: [1, 1, 1], rotation: [0, 0, 0] }));
const turretThings = sim.turrets.map(() => spawn({ turret: true, at: [1, 0, -90, 0], size: [1, 1, 1], rotation: [0, 0, 0] }));
const sparkThings = sim.sparks.map(() => spawn({ fx_spark: true, at: [1, 0, -90, 0], size: [0.001, 0.001, 0.001], color: COL_CYAN }));
const ringThings = sim.rings.map(() => spawn({ fx_ring: true, at: [1, 0, -90, 0], size: [0.001, 0.001, 0.001], color: COL_CYAN }));

// HUD & Overlays
const hudShields = spawn({ text: "███", style: `font:800 14px monospace; color:#44d1db; letter-spacing:3px;` });
const hudProg = spawn({ text: "STAGE 1  0%", style: `font:700 14px monospace; color:#edf1ff; letter-spacing:1px;` });
const hudBest = spawn({ text: "BEST 0%", style: `font:700 13px monospace; color:#9ba5c9; letter-spacing:1px;` });
const pauseBtn = spawn({
  press: {},
  text: "Pause",
  style: `font:700 12px monospace; color:#edf1ff; background:rgba(255,255,255,.08); border:1px solid rgba(255,255,255,.22); border-radius:6px; padding:4px 9px; cursor:pointer;`,
});
const soundBtn = spawn({
  press: {},
  text: "SFX ON",
  style: `font:700 12px monospace; color:#e6dcff; background:rgba(120,88,200,.28); border:1px solid rgba(180,150,255,.5); border-radius:6px; padding:4px 9px; cursor:pointer;`,
});

spawn({
  style: `position:absolute; top:calc(env(safe-area-inset-top) + 10px); left:14px; right:14px; display:flex; align-items:center; justify-content:space-between; gap:10px; pointer-events:none;`,
  children: [
    spawn({
      style: `display:flex; align-items:center; gap:14px; padding:6px 14px; border-radius:999px; background:rgba(18,20,34,.82); border:1px solid rgba(122,162,247,.28);`,
      children: [hudShields, hudProg],
    }),
    spawn({
      style: `display:flex; align-items:center; gap:10px; padding:6px 12px; border-radius:999px; background:rgba(18,20,34,.82); border:1px solid rgba(122,162,247,.28); pointer-events:auto;`,
      children: [hudBest, pauseBtn, soundBtn],
    }),
  ],
});

const overlayTitle = spawn({ text: "STAR VIPER", style: `font:900 38px monospace; color:#7aa2f7; letter-spacing:4px; text-align:center;` });
const overlaySub = spawn({ text: "Fly through the prism nebula and reach the Warp Gate.", style: `font:500 14px monospace; color:#d7def7; text-align:center;` });
const overlayHint = spawn({ text: "Arrows / WASD + Space, or Drag to steer & auto-fire", style: `font:500 12px monospace; color:#9ba5c9; text-align:center;` });
const actionBtn = spawn({
  press: {},
  text: "Launch",
  style: `margin-top:6px; font:800 15px monospace; color:#101424; background:#7aa2f7; border:2px solid #b8d1ff; border-radius:8px; padding:10px 28px; cursor:pointer; letter-spacing:1px;`,
});
const overlayCard = spawn({
  style: `position:absolute; left:50%; top:52%; transform:translate(-50%,-50%); display:flex; flex-direction:column; align-items:center; gap:10px; padding:24px 34px; background:rgba(18,20,34,.90); border:2px solid rgba(122,162,247,.5); border-radius:16px; box-shadow:0 16px 48px rgba(0,0,0,.65);`,
  children: [overlayTitle, overlaySub, overlayHint, actionBtn],
});

// Audio & 16-bit synthwave loop
let soundOn = true;
let audio = null;
let synthStep = 0;
let synthNextTime = 0;

function unlockAudio() {
  if (!soundOn || typeof AudioContext === "undefined") return;
  audio ??= new AudioContext();
  if (audio.state !== "running") void audio.resume().catch(() => {});
}

function playTone(freq, dur = 0.08, type = "square", slideTo = freq, vol = 0.08) {
  if (!soundOn || audio?.state !== "running") return;
  const t = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + dur);
  gain.gain.setValueAtTime(vol, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + dur);
}

function tickSynth() {
  if (!soundOn || sim.phase !== "playing" || !audio || audio.state !== "running") return;
  const now = audio.currentTime;
  if (synthNextTime < now - 0.15) synthNextTime = now + 0.04;
  const stepDur = 0.135;
  const bassSeq = [110, 110, 164.81, 110, 130.81, 130.81, 196, 130.81, 146.83, 146.83, 220, 146.83, 130.81, 146.83, 164.81, 196];
  const leadSeq = [
    440, 0, 523.25, 659.25, 587.33, 0, 523.25, 440,
    392, 0, 440, 523.25, 659.25, 0, 783.99, 659.25,
    587.33, 0, 659.25, 783.99, 880, 0, 783.99, 659.25,
    523.25, 587.33, 659.25, 0, 523.25, 0, 440, 0,
  ];
  while (synthNextTime < now + 0.18) {
    const t = synthNextTime;
    const st = synthStep++;
    const note = (f, d, ty, v) => {
      const osc = audio.createOscillator();
      const gain = audio.createGain();
      osc.type = ty;
      osc.frequency.setValueAtTime(f, t);
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.linearRampToValueAtTime(v, t + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + d);
      osc.connect(gain).connect(audio.destination);
      osc.start(t);
      osc.stop(t + d + 0.02);
    };
    note(bassSeq[st % bassSeq.length], stepDur * 0.8, "sawtooth", 0.026);
    const lf = leadSeq[st % leadSeq.length];
    if (lf > 0) note(lf, stepDur * 1.4, "triangle", 0.032);
    synthNextTime += stepDur;
  }
}

const earned = new Set();
function medal(name, title) {
  if (!me || earned.has(name)) return;
  earned.add(name);
  for (const p of having('player','feats')) if (p.player === me) {
    if (name === 'chain') p.feats.chain = true;
    if (name === 'ring') p.feats.ring = true;
    if (name === 'warp') p.feats.warp = true;
  }
  if (title) page.moment(title, 6, 2);
}
function handleEvents() {
  for (const ev of sim.events) {
    if (ev.type === 'kill') {
      if (ev.big) medal('ring', 'Took down a Ring Cruiser');
      if (ev.combo === 4) medal('chain', 'Four ships in one chain');
      if (ev.combo === 8 && !earned.has('maxCombo')) {
        earned.add('maxCombo');
        page.moment('Max combo in the Prism Nebula', 7, 2);
      }
    } else if (ev.type === 'win') {
      medal('warp');
      page.moment(sim.shields === 1 ? 'One shield left and I made the gate' : 'Through the Warp Gate!', 9, 2);
    } else if (ev.type === 'die' && sim.score >= 90) {
      page.moment('So close to the Warp Gate', 7, 2);
    }
    if (ev.type === "start") playTone(440, 0.12, "square", 880, 0.08);
    else if (ev.type === "fire") playTone(760 + (Math.random() - 0.5) * 90, 0.06, "square", 280, 0.06);
    else if (ev.type === "efire") playTone(300, 0.08, "triangle", 180, 0.05);
    else if (ev.type === "hit") playTone(980, 0.04, "square", 1320, 0.05);
    else if (ev.type === "kill") playTone(420 + ev.combo * 75, 0.09, "triangle", 680 + ev.combo * 95, 0.09);
    else if (ev.type === "hurt") playTone(320, 0.22, "sawtooth", 90, 0.12);
    else if (ev.type === "die") playTone(180, 0.35, "sawtooth", 60, 0.14);
    else if (ev.type === "win") {
      playTone(523.25, 0.25, "triangle", 523.25, 0.11);
      playTone(783.99, 0.42, "sine", 1046.5, 0.12);
    }
  }
}

let lastW = 0;
let lastH = 0;
let baseCamZ = 24;
let prevHudSig = "";

function updateLayout() {
  const cw = canvas.width || 1280;
  const ch = canvas.height || 720;
  if (cw === lastW && ch === lastH) return;
  lastW = cw; lastH = ch;
  const aspect = cw / Math.max(1, ch);
  const tanHalf = Math.tan(0.76 / 2);
  const distH = (PLAY_H / 2) / tanHalf;
  const distW = (PLAY_W / 2) / (tanHalf * Math.max(0.4, aspect));
  baseCamZ = Math.max(distH, distW) * 1.04;
}

function syncUI() {
  const pct = Math.min(100, Math.floor(sim.score));
  const bestPct = Math.min(100, Math.floor(sim.best));
  const sig = `${sim.phase}:${sim.shields}:${pct}:${bestPct}`;
  if (sig === prevHudSig) return;
  prevHudSig = sig;

  hudShields.text = "█".repeat(Math.max(0, sim.shields)) + "░".repeat(Math.max(0, MAX_SHIELDS - sim.shields));
  hudProg.text = `STAGE 1  ${pct}%`;
  hudBest.text = `BEST ${bestPct}%`;
  pauseBtn.text = sim.phase === "paused" ? "Resume" : "Pause";

  if (sim.phase === "playing") {
    overlayCard.style = `display:none;`;
  } else {
    if (sim.phase === "title") {
      overlayTitle.text = "STAR VIPER";
      overlaySub.text = "Fly through the prism nebula and reach the Warp Gate.";
      actionBtn.text = "Launch";
    } else if (sim.phase === "paused") {
      overlayTitle.text = "PAUSED";
      overlaySub.text = "Press Esc or P to resume";
      actionBtn.text = "Resume";
    } else if (sim.phase === "won") {
      overlayTitle.text = "STAGE CLEAR";
      overlaySub.text = `Warped through the Prism Nebula in ${Math.round(sim.stageTime)}s!`;
      actionBtn.text = "Fly Again";
    } else {
      overlayTitle.text = "SHIP DESTROYED";
      overlaySub.text = `Reached ${pct}% of Stage 1`;
      actionBtn.text = "Fly Again";
    }
    overlayCard.style = `position:absolute; left:50%; top:52%; transform:translate(-50%,-50%); display:flex; flex-direction:column; align-items:center; gap:10px; padding:24px 34px; background:rgba(18,20,34,.90); border:2px solid rgba(122,162,247,.5); border-radius:16px; box-shadow:0 16px 48px rgba(0,0,0,.65);`;
  }
}

function sync3D() {
  const t = sim.animTime;
  const shipVisible = sim.phase !== "over" && (sim.invulnTimer <= 0 || Math.sin(t * 36) > -0.35);
  shipThing.at = shipVisible ? [1, sim.px, sim.py, 0] : [1, 0, -90, 0];
  shipThing.rotation = [sim.roll, 0, sim.pitch];

  planetThing.rotation = [0, t * 0.05, 0];

  const gateX = LEVEL_LENGTH - sim.worldDist;
  if (gateX < HALF_W + 8) {
    gateThing.at = [1, gateX, 0, 0];
    gateThing.rotation = [0, 0, t * 1.1];
  } else {
    gateThing.at = [1, 0, -90, 0];
  }

  // Scrolling cavern columns
  const step = 1.4;
  const firstIdx = Math.floor((sim.worldDist - HALF_W - 4) / step);
  for (let i = 0; i < TERRAIN_COLS; i++) {
    const wx = (firstIdx + i) * step;
    const sx = wx - sim.worldDist;
    const prof = levelProfile(wx);
    topPillars[i].at = prof.topY < HALF_H + 3.6 ? [1, sx, prof.topY, 0] : [1, sx, 45, 0];
    botPillars[i].at = prof.botY > -HALF_H - 3.6 ? [1, sx, prof.botY, 0] : [1, sx, -45, 0];
  }

  for (let i = 0; i < sim.pBullets.length; i++) {
    const b = sim.pBullets[i];
    pBulletThings[i].at = b.active ? [1, b.x, b.y, 0] : [1, 0, -90, 0];
  }
  for (let i = 0; i < sim.eBullets.length; i++) {
    const b = sim.eBullets[i];
    eBulletThings[i].at = b.active ? [1, b.x, b.y, 0.15] : [1, 0, -90, 0];
  }
  for (let i = 0; i < sim.darts.length; i++) {
    const e = sim.darts[i];
    dartThings[i].at = e.active ? [1, e.x, e.y, 0] : [1, 0, -90, 0];
    dartThings[i].rotation = [e.roll, 0, 0];
  }
  for (let i = 0; i < sim.cruisers.length; i++) {
    const e = sim.cruisers[i];
    cruiserThings[i].at = e.active ? [1, e.x, e.y, 0] : [1, 0, -90, 0];
    cruiserThings[i].rotation = [0, 0, e.spin];
  }
  for (let i = 0; i < sim.turrets.length; i++) {
    const e = sim.turrets[i];
    turretThings[i].at = e.active ? [1, e.x, e.y, 0] : [1, 0, -90, 0];
    turretThings[i].rotation = [0, 0, e.onTop ? Math.PI : 0];
  }
  for (let i = 0; i < sim.sparks.length; i++) {
    const p = sim.sparks[i];
    if (!p.active) { sparkThings[i].at = [1, 0, -90, 0]; continue; }
    const sc = Math.max(0.05, 1 - p.age / p.life);
    sparkThings[i].at = [1, p.x, p.y, p.z];
    sparkThings[i].size = [sc, sc, sc];
    sparkThings[i].color = p.color;
  }
  for (let i = 0; i < sim.rings.length; i++) {
    const r = sim.rings[i];
    if (!r.active) { ringThings[i].at = [1, 0, -90, 0]; continue; }
    ringThings[i].at = [1, r.x, r.y, 0.2];
    ringThings[i].size = [r.scale, r.scale, 1];
    ringThings[i].color = r.color;
  }

  const sx = (Math.random() - 0.5) * sim.shake;
  const sy = (Math.random() - 0.5) * sim.shake;
  const camX = sim.phase === "playing" ? sim.px * 0.05 : 0;
  const camY = sim.phase === "playing" ? sim.py * 0.08 : 0;
  camThing.at = [1, camX + sx, camY + sy, baseCamZ];

  envParams[0] = sim.worldDist * 0.08 + sim.animTime * 0.35;
  envParams[1] = sim.px;
  envParams[2] = sim.py;
  envParams[3] = sim.shake;
  gpu.writeBuffer(envParams);
}

export function step(dt) {
  updateLayout();
  const c = ctrlThing.controls;

  if (soundBtn.press.pressed || c.mute.pressed) {
    soundOn = !soundOn;
    soundBtn.text = soundOn ? "SFX ON" : "SFX OFF";
    if (soundOn) unlockAudio();
  }

  if (pauseBtn.press.pressed || c.pause.pressed) {
    if (sim.phase === "playing") sim.phase = "paused";
    else if (sim.phase === "paused") sim.phase = "playing";
  }

  const startClicked = actionBtn.press.pressed || c.action.pressed;
  if (startClicked) unlockAudio();

  if (sim.phase === "paused" && actionBtn.press.pressed) {
    sim.phase = "playing";
  } else if ((sim.phase === "title" || sim.phase === "won" || sim.phase === "over") && startClicked) {
    resetSim(sim, "playing");
  }

  const mx = (c.right.held ? 1 : 0) - (c.left.held ? 1 : 0);
  const my = (c.up.held ? 1 : 0) - (c.down.held ? 1 : 0);
  let targetX;
  let targetY;
  if (pointer.down && sim.phase === "playing") {
    unlockAudio();
    if (pointer.direction && Math.abs(pointer.direction[2]) > 0.001) {
      const t = -pointer.origin[2] / pointer.direction[2];
      targetX = pointer.origin[0] + pointer.direction[0] * t;
      targetY = pointer.origin[1] + pointer.direction[1] * t;
    } else {
      const cw = canvas.width || 1280;
      const ch = canvas.height || 720;
      targetX = ((pointer.x / cw) * 2 - 1) * HALF_W;
      targetY = (1 - (pointer.y / ch) * 2) * HALF_H;
    }
  }

  stepSim(sim, dt, {
    mx,
    my,
    targetX,
    targetY,
    fire: c.fire.held || (pointer.down && sim.phase === "playing"),
  });

  handleEvents();
  tickSynth();
  sync3D();
  syncUI();
}
