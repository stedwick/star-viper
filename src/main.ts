import "./style.css";
import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import {
  buildWaveSchedule,
  formatProgress,
  HALF_H,
  HALF_W,
  LEVEL_LENGTH,
  levelProfile,
  MAX_SHIELDS,
  PLAY_H,
  PLAY_W,
  SCROLL_SPEED,
  type WaveDef,
} from "./level";
import {
  gameplayStart,
  gameplayStop,
  happytime,
  initPlatform,
  isMuted,
  onMuteChange,
  toggleMute,
} from "./platform";

const PALETTE = {
  background: "#1a1b26",
  foreground: "#a9b1d6",
  accent: "#7aa2f7",
  muted: "#414868",
  red: "#f7768e",
  green: "#9ece6a",
  yellow: "#e0af68",
  blue: "#7aa2f7",
  magenta: "#ad8ee6",
  cyan: "#44d1db",
  orange: "#ff9e64",
} as const;

const BEST_KEY = "star-viper:best";
const STEP = 1 / 120;
const MAX_PBULLETS = 48;
const MAX_EBULLETS = 48;
const MAX_PARTICLES = 320;
const MAX_RINGS = 16;

type GameState = "title" | "playing" | "paused" | "over" | "won" | "help";
type EnemyType = "dart" | "cruiser" | "turret";

interface PBullet {
  mesh: THREE.Group;
  active: boolean;
  x: number;
  y: number;
  vx: number;
}

interface EBullet {
  mesh: THREE.Group;
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
}

interface Enemy {
  type: EnemyType;
  mesh: THREE.Group;
  origMats: { mesh: THREE.Mesh; mat: THREE.Material | THREE.Material[] }[];
  x: number;
  y: number;
  baseY: number;
  age: number;
  hp: number;
  radius: number;
  flash: number;
  fireTimer: number;
  amp: number;
  freq: number;
  phase: number;
  speed: number;
  worldX: number;
  onTop: boolean;
  alive: boolean;
}

interface ShockRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  active: boolean;
  age: number;
  maxAge: number;
  maxScale: number;
}

interface Particle {
  active: boolean;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
}

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const cColor = (hex: string) => new THREE.Color(hex);
const mixCol = (a: string, b: string, t: number) => new THREE.Color(a).lerp(new THREE.Color(b), t);

function loadBest(): number | null {
  try {
    const raw = localStorage.getItem(BEST_KEY);
    if (!raw) return null;
    const val = Number(JSON.parse(raw));
    return Number.isFinite(val) ? val : null;
  } catch {
    return null;
  }
}

function saveBest(val: number) {
  try {
    localStorage.setItem(BEST_KEY, JSON.stringify(val));
  } catch {}
}

// WebGL renderer setup
let renderer: THREE.WebGLRenderer;
try {
  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
} catch (error) {
  for (const el of document.querySelectorAll(".screen, #hud")) el.remove();
  const msg = error instanceof Error ? error.message : "WebGL unavailable";
  document.body.insertAdjacentHTML(
    "beforeend",
    `<div class="screen show"><div class="card"><h1>NO 3D</h1><p>Star Viper needs WebGL, and this browser could not start it.</p><p class="dim">${msg}</p></div></div>`,
  );
  throw error;
}

renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = false;
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(PALETTE.background);
scene.fog = new THREE.Fog(PALETTE.background, 42, 95);

const camera = new THREE.PerspectiveCamera(44, window.innerWidth / Math.max(1, window.innerHeight), 0.1, 180);
scene.add(new THREE.HemisphereLight("#ffffff", PALETTE.background, 0.85));
const sun = new THREE.DirectionalLight("#ffffff", 1.6);
sun.position.set(10, 14, 18);
scene.add(sun);
const rimLight = new THREE.DirectionalLight(PALETTE.magenta, 0.9);
rimLight.position.set(-14, -10, 12);
scene.add(rimLight);
const fillLight = new THREE.DirectionalLight(PALETTE.cyan, 0.75);
fillLight.position.set(8, -12, 10);
scene.add(fillLight);

// Audio & 16-bit synthwave sequencer
let audio: AudioContext | null = null;
let synthStep = 0;
let synthNextTime = 0;

function unlockSound() {
  try {
    audio ??= new AudioContext();
    if (audio.state !== "running") void audio.resume().catch(() => {});
  } catch {}
}

function sound(freq = 440, seconds = 0.1, type: OscillatorType = "square", slideTo = freq, volume = 0.15) {
  if (isMuted() || audio?.state !== "running") return;
  const t = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t + seconds);
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(gain).connect(audio.destination);
  osc.start(t);
  osc.stop(t + seconds);
}

function noise(seconds = 0.15, volume = 0.2, tone = 2000) {
  if (isMuted() || audio?.state !== "running") return;
  const t = audio.currentTime;
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * seconds), audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  source.buffer = buffer;
  filter.type = "lowpass";
  filter.frequency.value = tone;
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(t);
}

function synthNote(freq: number, start: number, dur: number, type: OscillatorType, vol: number, cutoff: number) {
  if (!audio) return;
  const osc = audio.createOscillator();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(cutoff, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.linearRampToValueAtTime(vol, start + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(filter).connect(gain).connect(audio.destination);
  osc.start(start);
  osc.stop(start + dur + 0.02);
}

function tickSynthMusic() {
  if (isMuted() || state !== "playing" || !audio || audio.state !== "running") return;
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
    const step = synthStep++;
    const bFreq = bassSeq[step % bassSeq.length];
    synthNote(bFreq, t, stepDur * 0.8, "sawtooth", 0.032, 650);
    const lFreq = leadSeq[step % leadSeq.length];
    if (lFreq > 0) synthNote(lFreq, t, stepDur * 1.4, "triangle", 0.036, 2600);
    if (step % 8 === 0) {
      const root = bFreq * 2;
      synthNote(root, t, stepDur * 7.2, "sine", 0.018, 1200);
      synthNote(root * 1.5, t, stepDur * 7.2, "sine", 0.014, 1500);
    }
    synthNextTime += stepDur;
  }
}

// Procedural textures
function makeNebulaTexture(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 1024;
  cv.height = 512;
  const ctx = cv.getContext("2d")!;

  const sky = ctx.createLinearGradient(0, 0, 0, cv.height);
  sky.addColorStop(0, `#${mixCol(PALETTE.background, PALETTE.blue, 0.22).getHexString()}`);
  sky.addColorStop(0.5, `#${mixCol(PALETTE.background, PALETTE.magenta, 0.14).getHexString()}`);
  sky.addColorStop(1, `#${mixCol(PALETTE.background, PALETTE.cyan, 0.18).getHexString()}`);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, cv.width, cv.height);

  const clouds = [
    { x: 140, y: 150, rx: 280, ry: 170, col: PALETTE.magenta, a: 0.36 },
    { x: 420, y: 310, rx: 320, ry: 185, col: PALETTE.cyan, a: 0.34 },
    { x: 700, y: 175, rx: 290, ry: 175, col: PALETTE.blue, a: 0.32 },
    { x: 920, y: 340, rx: 260, ry: 165, col: PALETTE.orange, a: 0.28 },
    { x: 300, y: 230, rx: 210, ry: 130, col: PALETTE.accent, a: 0.24 },
    { x: 610, y: 270, rx: 240, ry: 140, col: PALETTE.yellow, a: 0.18 },
    { x: 820, y: 130, rx: 200, ry: 120, col: PALETTE.green, a: 0.16 },
  ];
  for (const c of clouds) {
    const rgb = cColor(c.col);
    const r = Math.round(rgb.r * 255);
    const gr = Math.round(rgb.g * 255);
    const b = Math.round(rgb.b * 255);
    for (const ox of [-cv.width, 0, cv.width]) {
      ctx.save();
      ctx.translate(c.x + ox, c.y);
      ctx.scale(1, c.ry / c.rx);
      const g = ctx.createRadialGradient(0, 0, 8, 0, 0, c.rx);
      g.addColorStop(0, `rgba(${r},${gr},${b},${c.a})`);
      g.addColorStop(0.45, `rgba(${r},${gr},${b},${c.a * 0.42})`);
      g.addColorStop(1, `rgba(${r},${gr},${b},0)`);
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, c.rx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  const wispCols = [PALETTE.cyan, PALETTE.magenta, PALETTE.yellow];
  for (let i = 0; i < 3; i++) {
    const rgb = cColor(wispCols[i]);
    const r = Math.round(rgb.r * 255);
    const gr = Math.round(rgb.g * 255);
    const b = Math.round(rgb.b * 255);
    for (const [width, alpha] of [[56, 0.06], [26, 0.09], [8, 0.14]] as const) {
      ctx.beginPath();
      const baseY = 145 + i * 105;
      for (let x = 0; x <= cv.width; x += 16) {
        const y = baseY + Math.sin((x / cv.width) * Math.PI * 4 + i * 1.9) * 38 + Math.cos((x / cv.width) * Math.PI * 2 - i) * 16;
        if (x === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = `rgba(${r},${gr},${b},${alpha})`;
      ctx.lineWidth = width;
      ctx.lineCap = "round";
      ctx.stroke();
    }
  }

  const starCols = [PALETTE.foreground, PALETTE.cyan, PALETTE.yellow, PALETTE.magenta];
  for (let i = 0; i < 140; i++) {
    const sx = (i * 197 + 43) % cv.width;
    const sy = (i * 113 + 29) % cv.height;
    const rad = i % 5 === 0 ? 1.8 : 1.0;
    ctx.fillStyle = starCols[i % starCols.length];
    ctx.globalAlpha = 0.35 + (i % 4) * 0.15;
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePlanetTexture(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 512;
  cv.height = 256;
  const ctx = cv.getContext("2d")!;
  const bands = [PALETTE.magenta, PALETTE.orange, PALETTE.yellow, PALETTE.cyan, PALETTE.blue, PALETTE.magenta];
  const grad = ctx.createLinearGradient(0, 0, 0, cv.height);
  bands.forEach((c, i) => grad.addColorStop(i / (bands.length - 1), c));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, cv.width, cv.height);
  for (let i = 0; i < 18; i++) {
    const y = (i / 18) * cv.height;
    ctx.fillStyle = i % 2 === 0 ? "rgba(255,255,255,0.12)" : "rgba(0,0,0,0.12)";
    ctx.fillRect(0, y, cv.width, 6 + (i % 4) * 3);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeRockTexture(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext("2d")!;
  const base = mixCol(PALETTE.muted, PALETTE.background, 0.35);
  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);

  const hi = mixCol(`#${base.getHexString()}`, PALETTE.accent, 0.22);
  const lo = mixCol(`#${base.getHexString()}`, "#000000", 0.35);
  for (let y = 0; y < 256; y += 32) {
    ctx.fillStyle = (y / 32) % 2 === 0 ? `#${hi.getHexString()}` : `#${lo.getHexString()}`;
    ctx.globalAlpha = 0.4;
    ctx.fillRect(0, y, 256, 14);
  }
  ctx.globalAlpha = 1;
  ctx.strokeStyle = `#${lo.getHexString()}`;
  ctx.lineWidth = 3;
  for (let y = 0; y < 256; y += 64) {
    ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(256, y); ctx.stroke();
  }
  const veinCols = [PALETTE.cyan, PALETTE.magenta, PALETTE.accent];
  for (let i = 0; i < 3; i++) {
    ctx.strokeStyle = veinCols[i];
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, 32 + i * 80);
    ctx.lineTo(128, 64 + i * 80);
    ctx.lineTo(256, 32 + i * 80);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(0.65, 3.2);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeHullTexture(): THREE.CanvasTexture {
  const cv = document.createElement("canvas");
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext("2d")!;
  const hull = mixCol(PALETTE.foreground, "#ffffff", 0.65);
  ctx.fillStyle = `#${hull.getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = PALETTE.accent;
  ctx.fillRect(0, 44, 256, 26);
  ctx.fillStyle = PALETTE.cyan;
  ctx.fillRect(0, 178, 256, 18);
  ctx.strokeStyle = "rgba(0,0,0,0.22)";
  ctx.lineWidth = 3;
  for (let i = 32; i < 256; i += 64) {
    ctx.beginPath(); ctx.moveTo(i, 0); ctx.lineTo(i, 256); ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// World & scene builders
const bgTexture = makeNebulaTexture();
const bgPlane = new THREE.Mesh(
  new THREE.PlaneGeometry(140, 74),
  new THREE.MeshBasicMaterial({ map: bgTexture, depthWrite: false }),
);
bgPlane.position.set(0, 0, -40);
scene.add(bgPlane);

const planetGroup = new THREE.Group();
planetGroup.add(new THREE.Mesh(
  new THREE.SphereGeometry(5.8, 28, 20),
  new THREE.MeshStandardMaterial({
    map: makePlanetTexture(),
    roughness: 0.65,
    metalness: 0.05,
    emissive: PALETTE.magenta,
    emissiveIntensity: 0.16,
  }),
));
const planetRings = new THREE.Mesh(
  new THREE.RingGeometry(7.4, 11.4, 48),
  new THREE.MeshBasicMaterial({ color: PALETTE.cyan, side: THREE.DoubleSide, transparent: true, opacity: 0.42 }),
);
planetRings.rotation.set(1.22, 0.32, -0.25);
planetGroup.add(planetRings);
const moonMesh = new THREE.Mesh(
  new THREE.SphereGeometry(1.35, 16, 12),
  new THREE.MeshStandardMaterial({ color: PALETTE.yellow, roughness: 0.5, emissive: PALETTE.orange, emissiveIntensity: 0.22 }),
);
moonMesh.position.set(-9.5, 4.6, 2.5);
planetGroup.add(moonMesh);
planetGroup.position.set(15, 3.8, -30);
scene.add(planetGroup);

// Starfield & dust
const starCount = 260;
const starPositions = new Float32Array(starCount * 3);
const starColors = new Float32Array(starCount * 3);
const starSpeeds = new Float32Array(starCount);
const starPalette = [PALETTE.cyan, PALETTE.yellow, PALETTE.magenta, PALETTE.orange, PALETTE.accent, PALETTE.foreground];
for (let i = 0; i < starCount; i++) {
  starPositions[i * 3] = (Math.random() * 2 - 1) * 34;
  starPositions[i * 3 + 1] = (Math.random() * 2 - 1) * 18;
  starPositions[i * 3 + 2] = -6 - Math.random() * 24;
  starSpeeds[i] = 2.4 + (1 - (-starPositions[i * 3 + 2] - 6) / 24) * 9.5;
  const c = cColor(starPalette[i % starPalette.length]).lerp(cColor("#ffffff"), 0.35);
  starColors[i * 3] = c.r; starColors[i * 3 + 1] = c.g; starColors[i * 3 + 2] = c.b;
}
const starGeo = new THREE.BufferGeometry();
starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
starGeo.setAttribute("color", new THREE.BufferAttribute(starColors, 3));
const starField = new THREE.Points(starGeo, new THREE.PointsMaterial({
  size: 0.26, vertexColors: true, transparent: true, opacity: 0.92, sizeAttenuation: true,
}));
scene.add(starField);

const dustCount = 65;
const dustPositions = new Float32Array(dustCount * 3);
const dustColors = new Float32Array(dustCount * 3);
for (let i = 0; i < dustCount; i++) {
  dustPositions[i * 3] = (Math.random() * 2 - 1) * 24;
  dustPositions[i * 3 + 1] = (Math.random() * 2 - 1) * 10;
  dustPositions[i * 3 + 2] = -2 + Math.random() * 4;
  const c = cColor(starPalette[(i * 2) % starPalette.length]);
  dustColors[i * 3] = c.r; dustColors[i * 3 + 1] = c.g; dustColors[i * 3 + 2] = c.b;
}
const dustGeo = new THREE.BufferGeometry();
dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPositions, 3));
dustGeo.setAttribute("color", new THREE.BufferAttribute(dustColors, 3));
const dustField = new THREE.Points(dustGeo, new THREE.PointsMaterial({
  size: 0.16, vertexColors: true, transparent: true, opacity: 0.55,
}));
scene.add(dustField);

const bgSpires: THREE.Mesh[] = [];
const spireGeo = new THREE.CylinderGeometry(1.1, 4.2, 6.2, 6);
const spireMat = new THREE.MeshStandardMaterial({
  color: mixCol(PALETTE.background, PALETTE.muted, 0.34),
  roughness: 0.9,
  emissive: PALETTE.blue,
  emissiveIntensity: 0.08,
  transparent: true,
  opacity: 0.55,
});
for (let i = 0; i < 12; i++) {
  const m = new THREE.Mesh(spireGeo, spireMat);
  const isTop = i % 2 === 0;
  m.scale.set(1.2 + (i % 3) * 0.45, 0.75 + ((i * 5) % 4) * 0.2, 0.8);
  m.rotation.z = isTop ? Math.PI : 0;
  m.position.set(-34 + i * 6.2, isTop ? 13.8 : -13.8, -24 - (i % 3) * 2);
  scene.add(m);
  bgSpires.push(m);
}

// Crystalline cavern columns
const rockMat = new THREE.MeshStandardMaterial({
  map: makeRockTexture(),
  roughness: 0.52,
  metalness: 0.28,
  emissive: PALETTE.blue,
  emissiveIntensity: 0.14,
});
const rimTopMat = new THREE.MeshStandardMaterial({ color: PALETTE.cyan, emissive: PALETTE.cyan, emissiveIntensity: 0.75, roughness: 0.25 });
const rimBotMat = new THREE.MeshStandardMaterial({ color: PALETTE.magenta, emissive: PALETTE.magenta, emissiveIntensity: 0.75, roughness: 0.25 });
const crystalMats = [PALETTE.cyan, PALETTE.magenta, PALETTE.green, PALETTE.yellow, PALETTE.accent].map(
  (col) => new THREE.MeshStandardMaterial({ color: col, roughness: 0.16, metalness: 0.18, emissive: col, emissiveIntensity: 0.85 }),
);
const rockGeo = new THREE.BoxGeometry(1.44, 10, 2.2);
const rimGeo = new THREE.BoxGeometry(1.44, 0.24, 2.32);
const crystalGeo = new THREE.OctahedronGeometry(0.42, 0);

const terrainCols: { topGroup: THREE.Group; botGroup: THREE.Group; worldX: number }[] = [];
for (let i = 0; i < 34; i++) {
  const topGroup = new THREE.Group();
  const topBlock = new THREE.Mesh(rockGeo, rockMat);
  topBlock.position.y = 5;
  const topRim = new THREE.Mesh(rimGeo, rimTopMat);
  topRim.position.y = 0.06;
  topGroup.add(topBlock, topRim);

  const botGroup = new THREE.Group();
  const botBlock = new THREE.Mesh(rockGeo, rockMat);
  botBlock.position.y = -5;
  const botRim = new THREE.Mesh(rimGeo, rimBotMat);
  botRim.position.y = -0.06;
  botGroup.add(botBlock, botRim);

  if (i % 3 === 0) {
    const tc1 = new THREE.Mesh(crystalGeo, crystalMats[(i / 3) % crystalMats.length | 0]);
    tc1.scale.set(0.65, 1.9, 0.65); tc1.rotation.z = 0.22; tc1.position.set(-0.12, -0.42, 0.28);
    const tc2 = new THREE.Mesh(crystalGeo, crystalMats[(i / 3 + 1) % crystalMats.length | 0]);
    tc2.scale.set(0.45, 1.25, 0.45); tc2.rotation.z = -0.35; tc2.position.set(0.32, -0.25, -0.22);
    topGroup.add(tc1, tc2);
  }
  if ((i + 1) % 3 === 0) {
    const bc1 = new THREE.Mesh(crystalGeo, crystalMats[((i + 1) / 3 + 2) % crystalMats.length | 0]);
    bc1.scale.set(0.65, 1.9, 0.65); bc1.rotation.z = -0.22; bc1.position.set(0.1, 0.42, 0.28);
    const bc2 = new THREE.Mesh(crystalGeo, crystalMats[((i + 1) / 3 + 3) % crystalMats.length | 0]);
    bc2.scale.set(0.45, 1.25, 0.45); bc2.rotation.z = 0.35; bc2.position.set(-0.3, 0.25, -0.22);
    botGroup.add(bc1, bc2);
  }
  scene.add(topGroup, botGroup);
  terrainCols.push({ topGroup, botGroup, worldX: 0 });
}

// Warp Gate
const warpGate = new THREE.Group();
const gateRings: THREE.Mesh[] = [];
[PALETTE.cyan, PALETTE.magenta, PALETTE.yellow].forEach((col, i) => {
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(4.3 - i * 0.72, 0.22 - i * 0.03, 12, 36),
    new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 1.1, roughness: 0.2 }),
  );
  ring.rotation.y = Math.PI / 2.6;
  warpGate.add(ring);
  gateRings.push(ring);
});
const gateCore = new THREE.Mesh(
  new THREE.CircleGeometry(2.6, 32),
  new THREE.MeshBasicMaterial({ color: PALETTE.accent, transparent: true, opacity: 0.45, side: THREE.DoubleSide }),
);
gateCore.rotation.y = Math.PI / 2.6;
warpGate.add(gateCore);
warpGate.visible = false;
scene.add(warpGate);

// Player Vic Viper
const player = new THREE.Group();
const playerVisual = new THREE.Group();
player.add(playerVisual);

const hullMat = new THREE.MeshStandardMaterial({ map: makeHullTexture(), roughness: 0.28, metalness: 0.45, emissive: PALETTE.accent, emissiveIntensity: 0.18 });
const trimMat = new THREE.MeshStandardMaterial({ color: PALETTE.cyan, roughness: 0.25, metalness: 0.35, emissive: PALETTE.cyan, emissiveIntensity: 0.55 });
const accentMat = new THREE.MeshStandardMaterial({ color: PALETTE.orange, roughness: 0.3, metalness: 0.25, emissive: PALETTE.orange, emissiveIntensity: 0.55 });
const canopyMat = new THREE.MeshStandardMaterial({ color: PALETTE.yellow, roughness: 0.1, metalness: 0.2, emissive: PALETTE.yellow, emissiveIntensity: 0.9 });

const bodyShape = new THREE.Shape();
bodyShape.moveTo(-1.15, -0.22);
bodyShape.lineTo(0.25, -0.34);
bodyShape.lineTo(1.38, -0.06);
bodyShape.lineTo(1.38, 0.06);
bodyShape.lineTo(0.35, 0.34);
bodyShape.lineTo(-0.55, 0.36);
bodyShape.lineTo(-1.18, 0.18);
bodyShape.closePath();
const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, { depth: 0.52, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 2 });
bodyGeo.translate(0, 0, -0.26);
playerVisual.add(new THREE.Mesh(bodyGeo, hullMat));

const prongGeo = new THREE.BoxGeometry(1.15, 0.14, 0.16);
const topProng = new THREE.Mesh(prongGeo, trimMat); topProng.position.set(0.82, 0.18, 0.22);
const botProng = new THREE.Mesh(prongGeo, trimMat); botProng.position.set(0.82, -0.18, -0.22);
playerVisual.add(topProng, botProng);

const wingShape = new THREE.Shape();
wingShape.moveTo(-0.85, 0); wingShape.lineTo(0.35, 0); wingShape.lineTo(-0.55, 1.35); wingShape.lineTo(-1.05, 1.15); wingShape.closePath();
const wingGeo = new THREE.ExtrudeGeometry(wingShape, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 1 });
wingGeo.translate(0, 0, -0.05);
const wingTop = new THREE.Mesh(wingGeo, hullMat); wingTop.rotation.x = Math.PI / 2 - 0.24; wingTop.position.set(-0.08, 0.04, 0.15);
const wingBot = new THREE.Mesh(wingGeo, hullMat); wingBot.rotation.x = -Math.PI / 2 + 0.24; wingBot.position.set(-0.08, -0.04, -0.15);
playerVisual.add(wingTop, wingBot);

const finShape = new THREE.Shape();
finShape.moveTo(-0.98, 0.18); finShape.lineTo(-0.22, 0.22); finShape.lineTo(-0.85, 0.88); finShape.lineTo(-1.18, 0.78); finShape.closePath();
const finGeo = new THREE.ExtrudeGeometry(finShape, { depth: 0.09, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1 });
finGeo.translate(0, 0, -0.045);
const dorsalFin = new THREE.Mesh(finGeo, accentMat);
const ventralFin = new THREE.Mesh(finGeo, accentMat); ventralFin.scale.y = -0.78;
playerVisual.add(dorsalFin, ventralFin);

const canopy = new THREE.Mesh(new THREE.SphereGeometry(0.32, 16, 12), canopyMat);
canopy.scale.set(1.75, 0.68, 0.78); canopy.position.set(0.15, 0.24, 0);
playerVisual.add(canopy);

const nozzleGeo = new THREE.CylinderGeometry(0.17, 0.22, 0.42, 12);
nozzleGeo.rotateZ(Math.PI / 2);
const nozzleU = new THREE.Mesh(nozzleGeo, trimMat); nozzleU.position.set(-1.15, 0.16, 0.16);
const nozzleD = new THREE.Mesh(nozzleGeo, trimMat); nozzleD.position.set(-1.15, -0.16, -0.16);
playerVisual.add(nozzleU, nozzleD);

const flameGeo = new THREE.ConeGeometry(0.19, 1.25, 10); flameGeo.rotateZ(Math.PI / 2); flameGeo.translate(-0.62, 0, 0);
const flameCoreGeo = new THREE.ConeGeometry(0.1, 0.75, 8); flameCoreGeo.rotateZ(Math.PI / 2); flameCoreGeo.translate(-0.37, 0, 0);
const flameL = new THREE.Group();
flameL.add(
  new THREE.Mesh(flameGeo, new THREE.MeshBasicMaterial({ color: PALETTE.orange, transparent: true, opacity: 0.92 })),
  new THREE.Mesh(flameCoreGeo, new THREE.MeshBasicMaterial({ color: PALETTE.yellow })),
);
flameL.position.set(-1.32, 0.16, 0.16);
const flameR = flameL.clone();
flameR.position.set(-1.32, -0.16, -0.16);
playerVisual.add(flameL, flameR);

const muzzleFlash = new THREE.Mesh(
  new THREE.OctahedronGeometry(0.34, 0),
  new THREE.MeshBasicMaterial({ color: PALETTE.yellow, transparent: true, opacity: 0.95 }),
);
muzzleFlash.position.set(1.52, 0, 0);
muzzleFlash.visible = false;
playerVisual.add(muzzleFlash);

const shieldHaloMat = new THREE.MeshBasicMaterial({ color: PALETTE.cyan, transparent: true, opacity: 0.0 });
const shieldHalo = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.055, 10, 32), shieldHaloMat);
playerVisual.add(shieldHalo);
scene.add(player);

// Enemy prototypes
const dartProto = new THREE.Group();
const dartShape = new THREE.Shape();
dartShape.moveTo(-0.95, 0); dartShape.lineTo(0.42, 0.56); dartShape.lineTo(0.88, 0.22);
dartShape.lineTo(0.55, 0); dartShape.lineTo(0.88, -0.22); dartShape.lineTo(0.42, -0.56); dartShape.closePath();
const dartGeo = new THREE.ExtrudeGeometry(dartShape, { depth: 0.24, bevelEnabled: true, bevelThickness: 0.06, bevelSize: 0.05, bevelSegments: 1 });
dartGeo.translate(0, 0, -0.12);
dartProto.add(new THREE.Mesh(dartGeo, new THREE.MeshStandardMaterial({ color: PALETTE.magenta, roughness: 0.28, metalness: 0.35, emissive: PALETTE.magenta, emissiveIntensity: 0.45 })));
const dartFin = new THREE.Mesh(new THREE.ConeGeometry(0.28, 1.15, 4), new THREE.MeshStandardMaterial({ color: PALETTE.red, roughness: 0.3, metalness: 0.25, emissive: PALETTE.red, emissiveIntensity: 0.5 }));
dartFin.rotation.z = Math.PI / 2; dartFin.position.set(0.05, 0, 0);
const dartEye = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), new THREE.MeshBasicMaterial({ color: PALETTE.yellow }));
dartEye.position.set(-0.32, 0, 0.14);
dartProto.add(dartFin, dartEye);

const cruiserProto = new THREE.Group();
const nodeMat = new THREE.MeshStandardMaterial({ color: PALETTE.yellow, emissive: PALETTE.yellow, emissiveIntensity: 0.85, roughness: 0.2 });
cruiserProto.add(
  new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.22, 10, 20), new THREE.MeshStandardMaterial({ color: PALETTE.orange, roughness: 0.28, metalness: 0.45, emissive: PALETTE.orange, emissiveIntensity: 0.42 })),
  new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 1), new THREE.MeshStandardMaterial({ color: PALETTE.red, emissive: PALETTE.red, emissiveIntensity: 1.1, roughness: 0.15 })),
);
for (let i = 0; i < 4; i++) {
  const a = (i / 4) * Math.PI * 2;
  const node = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), nodeMat);
  node.position.set(Math.cos(a) * 0.96, Math.sin(a) * 0.96, 0.12);
  cruiserProto.add(node);
}

const turretProto = new THREE.Group();
const turretBase = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.78, 0.62, 8), new THREE.MeshStandardMaterial({ color: PALETTE.accent, roughness: 0.35, metalness: 0.45, emissive: PALETTE.magenta, emissiveIntensity: 0.35 }));
const turretDome = new THREE.Mesh(new THREE.SphereGeometry(0.54, 12, 10), new THREE.MeshStandardMaterial({ color: PALETTE.red, roughness: 0.25, emissive: PALETTE.red, emissiveIntensity: 0.75 }));
turretDome.position.y = 0.25;
const turretBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.95, 8), nodeMat);
turretBarrel.rotation.z = Math.PI / 2; turretBarrel.position.set(-0.52, 0.32, 0);
turretProto.add(turretBase, turretDome, turretBarrel);

const hitFlashMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });

// Pools
const pBullets: PBullet[] = [];
const pBulletGeo = new THREE.CapsuleGeometry(0.10, 1.25, 4, 8); pBulletGeo.rotateZ(Math.PI / 2);
const pSheathGeo = new THREE.CapsuleGeometry(0.19, 1.35, 4, 8); pSheathGeo.rotateZ(Math.PI / 2);
const pCoreMat = new THREE.MeshBasicMaterial({ color: "#ffffff" });
const pSheathMatA = new THREE.MeshBasicMaterial({ color: PALETTE.cyan, transparent: true, opacity: 0.72 });
const pSheathMatB = new THREE.MeshBasicMaterial({ color: PALETTE.magenta, transparent: true, opacity: 0.65 });
for (let i = 0; i < MAX_PBULLETS; i++) {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(pBulletGeo, pCoreMat), new THREE.Mesh(pSheathGeo, i % 2 === 0 ? pSheathMatA : pSheathMatB));
  group.visible = false;
  scene.add(group);
  pBullets.push({ mesh: group, active: false, x: 0, y: 0, vx: 38 });
}

const eBullets: EBullet[] = [];
const eBulletGeo = new THREE.SphereGeometry(0.28, 10, 10);
const eBulletMat = new THREE.MeshBasicMaterial({ color: PALETTE.red });
const eHaloGeo = new THREE.RingGeometry(0.32, 0.44, 14);
const eHaloMat = new THREE.MeshBasicMaterial({ color: PALETTE.yellow, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
for (let i = 0; i < MAX_EBULLETS; i++) {
  const group = new THREE.Group();
  group.add(new THREE.Mesh(eBulletGeo, eBulletMat), new THREE.Mesh(eHaloGeo, eHaloMat));
  group.visible = false;
  scene.add(group);
  eBullets.push({ mesh: group, active: false, x: 0, y: 0, vx: 0, vy: 0 });
}

const shockRings: ShockRing[] = [];
const shockGeo = new THREE.RingGeometry(0.35, 0.55, 24);
for (let i = 0; i < MAX_RINGS; i++) {
  const mat = new THREE.MeshBasicMaterial({ color: PALETTE.yellow, side: THREE.DoubleSide, transparent: true, opacity: 0 });
  const mesh = new THREE.Mesh(shockGeo, mat);
  mesh.visible = false;
  scene.add(mesh);
  shockRings.push({ mesh, mat, active: false, age: 0, maxAge: 0.35, maxScale: 4 });
}

const particlePos = new Float32Array(MAX_PARTICLES * 3);
const particleCol = new Float32Array(MAX_PARTICLES * 3);
const particleData: Particle[] = [];
let particleCursor = 0;
for (let i = 0; i < MAX_PARTICLES; i++) {
  particlePos[i * 3 + 2] = -999;
  particleData.push({ active: false, vx: 0, vy: 0, vz: 0, age: 0, life: 0.5 });
}
const pGeo = new THREE.BufferGeometry();
pGeo.setAttribute("position", new THREE.BufferAttribute(particlePos, 3));
pGeo.setAttribute("color", new THREE.BufferAttribute(particleCol, 3));
const particleMesh = new THREE.Points(pGeo, new THREE.PointsMaterial({
  size: 0.38, vertexColors: true, transparent: true, opacity: 0.95, sizeAttenuation: true,
}));
particleMesh.frustumCulled = false;
scene.add(particleMesh);

// Bloom postprocessing
const composer = new EffectComposer(renderer);
composer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
composer.addPass(new RenderPass(scene, camera));
const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.52, 0.48, 0.62);
composer.addPass(bloomPass);
composer.addPass(new OutputPass());

// Simulation state
let state: GameState = "title";
let helpFrom: GameState = "title";
let score = 0;
let best = loadBest();
let shake = 0;
let baseCamZ = 22;
let camTargetX = 0;
let camTargetY = 0;
let worldDist = 0;
let shields = MAX_SHIELDS;
let invulnTimer = 0;
let fireCooldown = 0;
let muzzleTimer = 0;
let nextWaveIndex = 0;
let waveSchedule: WaveDef[] = [];
let enemies: Enemy[] = [];
let comboCount = 0;
let comboTimer = 0;
let thrustEmitAccum = 0;
let stageTime = 0;
let gateCleared = false;
let playerVelX = 0;
let playerVelY = 0;

// Controls (keyboard + touch/mouse drag flight)
const ACTIONS = {
  left: ["ArrowLeft", "KeyA"],
  right: ["ArrowRight", "KeyD"],
  up: ["ArrowUp", "KeyW"],
  down: ["ArrowDown", "KeyS"],
  action: ["Space", "Enter"],
  fire: ["Space", "KeyZ", "KeyJ"],
  pause: ["Escape", "KeyP"],
  mute: ["KeyM"],
  help: ["Slash"],
} as const;
type ActionName = keyof typeof ACTIONS;

const held = new Set<string>();
const pressed = new Set<string>();
const isHeld = (a: ActionName) => ACTIONS[a].some((c) => held.has(c));
const wasPressed = (a: ActionName) => ACTIONS[a].some((c) => pressed.has(c));

let pointerActive = false;
const pointerNdc = new THREE.Vector2();
const raycaster = new THREE.Raycaster();
const playPlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const pointerWorld = new THREE.Vector3();

function updatePointer(event: PointerEvent) {
  const rect = renderer.domElement.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;
  pointerNdc.set(
    ((event.clientX - rect.left) / rect.width) * 2 - 1,
    -((event.clientY - rect.top) / rect.height) * 2 + 1,
  );
  raycaster.setFromCamera(pointerNdc, camera);
  raycaster.ray.intersectPlane(playPlane, pointerWorld);
}

// Helpers
function spawnParticle(x: number, y: number, z: number, vx: number, vy: number, vz: number, colorHex: string, life = 0.45) {
  const idx = particleCursor;
  particleCursor = (particleCursor + 1) % MAX_PARTICLES;
  const p = particleData[idx];
  p.active = true; p.vx = vx; p.vy = vy; p.vz = vz; p.age = 0; p.life = life;
  particlePos[idx * 3] = x; particlePos[idx * 3 + 1] = y; particlePos[idx * 3 + 2] = z;
  const c = cColor(colorHex);
  particleCol[idx * 3] = c.r; particleCol[idx * 3 + 1] = c.g; particleCol[idx * 3 + 2] = c.b;
}

function burstExplosion(x: number, y: number, colors: string[], count = 24, ringScale = 3.2) {
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = 2.5 + Math.random() * 11;
    spawnParticle(x, y, (Math.random() - 0.5) * 0.6, Math.cos(a) * spd, Math.sin(a) * spd, (Math.random() - 0.5) * 4, colors[i % colors.length], 0.28 + Math.random() * 0.38);
  }
  const ring = shockRings.find((r) => !r.active);
  if (ring) {
    ring.active = true; ring.age = 0; ring.maxAge = 0.34; ring.maxScale = ringScale;
    ring.mat.color.set(colors[0]);
    ring.mesh.position.set(x, y, 0.2);
    ring.mesh.scale.setScalar(0.5);
    ring.mesh.visible = true;
  }
}

function spawnEnemy(type: EnemyType, x: number, y: number, opts: { amp?: number; freq?: number; phase?: number; speed?: number; worldX?: number; onTop?: boolean } = {}) {
  const proto = type === "dart" ? dartProto : type === "cruiser" ? cruiserProto : turretProto;
  const mesh = proto.clone(true);
  const origMats: Enemy["origMats"] = [];
  mesh.traverse((obj) => {
    if (obj instanceof THREE.Mesh) origMats.push({ mesh: obj, mat: obj.material });
  });
  if (type === "turret" && opts.onTop) mesh.scale.y = -1;
  mesh.position.set(x, y, 0);
  scene.add(mesh);
  enemies.push({
    type, mesh, origMats, x, y, baseY: y, age: 0,
    hp: type === "dart" ? 1 : type === "cruiser" ? 3 : 2,
    radius: type === "dart" ? 0.72 : type === "cruiser" ? 1.05 : 0.78,
    flash: 0,
    fireTimer: type === "cruiser" ? 1.15 : type === "turret" ? 1.0 : 99,
    amp: opts.amp ?? 2.3,
    freq: opts.freq ?? 2.8,
    phase: opts.phase ?? 0,
    speed: opts.speed ?? 10.5,
    worldX: opts.worldX ?? 0,
    onTop: Boolean(opts.onTop),
    alive: true,
  });
}

function spawnEnemyBullet(x: number, y: number, tx: number, ty: number, speed = 9.5) {
  const b = eBullets.find((item) => !item.active);
  if (!b) return;
  const dx = tx - x;
  const dy = ty - y;
  const len = Math.hypot(dx, dy) || 1;
  b.active = true; b.x = x; b.y = y;
  b.vx = (dx / len) * speed; b.vy = (dy / len) * speed;
  b.mesh.position.set(x, y, 0.15);
  b.mesh.visible = true;
}

function triggerWave(w: WaveDef) {
  const spawnX = HALF_W + 2.2;
  if (w.kind === "darts") {
    for (let i = 0; i < w.count; i++) {
      spawnEnemy("dart", spawnX + i * 2.1, w.y, { amp: w.amp, freq: w.freq, phase: i * 0.55, speed: 11.2 });
    }
  } else if (w.kind === "cruiser") {
    const prof = levelProfile(worldDist + spawnX);
    const safeY = THREE.MathUtils.clamp(w.y, prof.botY + 2.0, prof.topY - 2.0);
    spawnEnemy("cruiser", spawnX, safeY, { speed: 6.2 });
  } else if (w.kind === "turret") {
    const wx = worldDist + spawnX;
    const prof = levelProfile(wx);
    if (!prof.active) return;
    spawnEnemy("turret", spawnX, w.onTop ? prof.topY - 0.35 : prof.botY + 0.35, { worldX: wx, onTop: w.onTop });
  }
}

function updateTerrainLayout() {
  const step = 1.4;
  const firstIndex = Math.floor((worldDist - HALF_W - 4) / step);
  for (let i = 0; i < terrainCols.length; i++) {
    const col = terrainCols[i];
    const worldX = (firstIndex + i) * step;
    const screenX = worldX - worldDist;
    const prof = levelProfile(worldX);
    col.worldX = worldX;
    col.topGroup.position.set(screenX, prof.topY, 0);
    col.botGroup.position.set(screenX, prof.botY, 0);
    col.topGroup.visible = prof.topY < HALF_H + 3.6;
    col.botGroup.visible = prof.botY > -HALF_H - 3.6;
  }
}

function updateShieldHud() {
  document.querySelectorAll("#shields .pip").forEach((pip, i) => pip.classList.toggle("off", i >= shields));
}

function show(next: GameState) {
  state = next;
  for (const id of ["title", "paused", "over", "help"] as const) {
    $(id).classList.toggle("show", id === next || (id === "over" && next === "won"));
  }
  $("btn-pause").textContent = next === "paused" ? "Resume" : "Pause";
  if (next === "playing") gameplayStart();
  else gameplayStop();
}

function reset() {
  for (const e of enemies) scene.remove(e.mesh);
  enemies = [];
  for (const b of pBullets) { b.active = false; b.mesh.visible = false; }
  for (const b of eBullets) { b.active = false; b.mesh.visible = false; }
  for (const r of shockRings) { r.active = false; r.mesh.visible = false; }
  for (let i = 0; i < MAX_PARTICLES; i++) {
    particleData[i].active = false;
    particlePos[i * 3 + 2] = -999;
  }
  particleMesh.geometry.attributes.position.needsUpdate = true;

  worldDist = 0; stageTime = 0; shields = MAX_SHIELDS; invulnTimer = 0;
  fireCooldown = 0; muzzleTimer = 0; comboCount = 0; comboTimer = 0;
  gateCleared = false; playerVelX = 0; playerVelY = 0; score = 0;

  waveSchedule = buildWaveSchedule();
  nextWaveIndex = 0;

  player.visible = true;
  player.position.set(-8.5, 0, 0);
  playerVisual.rotation.set(0, 0, 0);
  warpGate.visible = false;
  updateTerrainLayout();
  updateShieldHud();
  $("progress-fill").style.width = "0%";
}

function startRound() {
  unlockSound();
  reset();
  show("playing");
  sound(440, 0.12, "square", 880);
}

function endRound(won: boolean, title: string, detail: string) {
  if (state !== "playing") return;
  const isBest = score > (best ?? 0);
  if (isBest) {
    best = score;
    saveBest(best);
    $("best").textContent = formatProgress(best);
  }
  $("over-title").textContent = title;
  $("over-detail").textContent = detail;
  $("over-best").textContent = isBest ? "New best!" : "";
  if (won) happytime();
  show(won ? "won" : "over");
}

function hurtPlayer() {
  if (invulnTimer > 0 || gateCleared) return;
  shields--;
  updateShieldHud();
  invulnTimer = 1.45;
  shake = shields <= 0 ? 0.7 : 0.42;
  burstExplosion(
    player.position.x,
    player.position.y,
    [PALETTE.cyan, PALETTE.orange, PALETTE.yellow, PALETTE.red],
    shields <= 0 ? 48 : 26,
    shields <= 0 ? 5.2 : 3.4,
  );
  noise(shields <= 0 ? 0.55 : 0.28, shields <= 0 ? 0.35 : 0.24, shields <= 0 ? 420 : 900);
  sound(shields <= 0 ? 180 : 320, 0.28, "sawtooth", 75, 0.16);
  if (shields <= 0) {
    player.visible = false;
    endRound(false, "SHIP DESTROYED", `Reached ${formatProgress(score)} of Stage 1`);
  }
}

function update(dt: number) {
  stageTime += dt;
  worldDist += SCROLL_SPEED * dt;
  score = Math.min(100, (worldDist / LEVEL_LENGTH) * 100);
  $("progress-fill").style.width = `${score.toFixed(1)}%`;

  if (invulnTimer > 0) invulnTimer = Math.max(0, invulnTimer - dt);
  if (muzzleTimer > 0) muzzleTimer = Math.max(0, muzzleTimer - dt);
  if (comboTimer > 0) {
    comboTimer -= dt;
    if (comboTimer <= 0) comboCount = 0;
  }

  // Flight: keyboard 8-way or smooth pointer drag
  const mx = (isHeld("right") ? 1 : 0) - (isHeld("left") ? 1 : 0);
  const my = (isHeld("up") ? 1 : 0) - (isHeld("down") ? 1 : 0);
  const speed = 13.8;
  if (mx !== 0 || my !== 0) {
    const mLen = Math.hypot(mx, my) || 1;
    playerVelX = (mx / mLen) * speed;
    playerVelY = (my / mLen) * speed;
    player.position.x = THREE.MathUtils.clamp(player.position.x + playerVelX * dt, -HALF_W + 1.8, HALF_W - 2.2);
    player.position.y = THREE.MathUtils.clamp(player.position.y + playerVelY * dt, -HALF_H + 1.1, HALF_H - 1.7);
  } else if (pointerActive) {
    const tx = THREE.MathUtils.clamp(pointerWorld.x, -HALF_W + 1.8, HALF_W - 2.2);
    const ty = THREE.MathUtils.clamp(pointerWorld.y, -HALF_H + 1.1, HALF_H - 1.7);
    const nx = THREE.MathUtils.damp(player.position.x, tx, 16, dt);
    const ny = THREE.MathUtils.damp(player.position.y, ty, 16, dt);
    playerVelX = (nx - player.position.x) / dt;
    playerVelY = (ny - player.position.y) / dt;
    player.position.x = nx;
    player.position.y = ny;
  } else {
    playerVelX = 0;
    playerVelY = 0;
  }

  // Twin plasma lasers
  fireCooldown = Math.max(0, fireCooldown - dt);
  if ((isHeld("fire") || pointerActive) && fireCooldown <= 0) {
    fireCooldown = 0.135;
    muzzleTimer = 0.055;
    let fired = 0;
    for (const offsetY of [0.22, -0.22]) {
      const b = pBullets.find((item) => !item.active);
      if (b) {
        b.active = true;
        b.x = player.position.x + 1.45;
        b.y = player.position.y + offsetY;
        b.mesh.position.set(b.x, b.y, 0);
        b.mesh.visible = true;
        fired++;
      }
    }
    if (fired > 0) sound(760 + (Math.random() - 0.5) * 90, 0.065, "square", 280, 0.075);
  }

  // Terrain & collision
  updateTerrainLayout();
  const profAtPlayer = levelProfile(worldDist + player.position.x);
  if (player.position.y + 0.52 > profAtPlayer.topY || player.position.y - 0.52 < profAtPlayer.botY) {
    player.position.y = THREE.MathUtils.clamp(player.position.y, profAtPlayer.botY + 1.1, profAtPlayer.topY - 1.1);
    hurtPlayer();
    if (state !== "playing") return;
  }

  while (nextWaveIndex < waveSchedule.length && worldDist >= waveSchedule[nextWaveIndex].dist) {
    triggerWave(waveSchedule[nextWaveIndex]);
    nextWaveIndex++;
  }

  const gateScreenX = LEVEL_LENGTH - worldDist;
  if (gateScreenX < HALF_W + 8) {
    warpGate.visible = true;
    warpGate.position.set(gateScreenX, 0, 0);
    if (!gateCleared && player.position.x >= gateScreenX - 1.4 && Math.abs(player.position.y) < 4.8) {
      gateCleared = true;
      score = 100;
      $("progress-fill").style.width = "100%";
      shake = 0.35;
      burstExplosion(gateScreenX, player.position.y, [PALETTE.cyan, PALETTE.magenta, PALETTE.yellow, PALETTE.accent], 42, 6.2);
      sound(523.25, 0.25, "triangle", 523.25, 0.14);
      sound(659.25, 0.32, "triangle", 659.25, 0.12);
      sound(783.99, 0.42, "sine", 1046.5, 0.14);
      endRound(true, "STAGE CLEAR", `Warped through the Prism Nebula in ${Math.round(stageTime)}s`);
      return;
    }
  }

  for (const b of pBullets) {
    if (!b.active) continue;
    b.x += b.vx * dt;
    b.mesh.position.set(b.x, b.y, 0);
    const prof = levelProfile(worldDist + b.x);
    if (b.x > HALF_W + 2 || b.y > prof.topY || b.y < prof.botY) {
      if (b.x <= HALF_W + 2) spawnParticle(b.x, b.y, 0, -4, (Math.random() - 0.5) * 4, 0, PALETTE.cyan, 0.18);
      b.active = false;
      b.mesh.visible = false;
    }
  }

  for (const e of enemies) {
    if (!e.alive) continue;
    e.age += dt;
    if (e.flash > 0) {
      e.flash -= dt;
      if (e.flash <= 0) for (const o of e.origMats) o.mesh.material = o.mat;
    }

    if (e.type === "dart") {
      e.x -= e.speed * dt;
      e.y = e.baseY + Math.sin(e.age * e.freq + e.phase) * e.amp;
      e.mesh.rotation.x = Math.cos(e.age * e.freq + e.phase) * 0.55;
    } else if (e.type === "cruiser") {
      const slow = e.x < 9.5 && e.x > 2.5 ? 0.36 : 1.0;
      e.x -= e.speed * slow * dt;
      e.y = e.baseY + Math.sin(e.age * 1.8) * 0.8;
      e.mesh.rotation.z += dt * 2.2;
      e.fireTimer -= dt;
      if (e.fireTimer <= 0 && e.x < HALF_W - 1 && e.x > player.position.x + 2) {
        e.fireTimer = 1.65;
        spawnEnemyBullet(e.x - 0.6, e.y, player.position.x, player.position.y, 9.2);
        sound(310, 0.08, "triangle", 190, 0.06);
      }
    } else {
      e.x = e.worldX - worldDist;
      e.fireTimer -= dt;
      if (e.fireTimer <= 0 && e.x < HALF_W - 0.8 && e.x > -HALF_W + 2) {
        e.fireTimer = 1.85;
        spawnEnemyBullet(e.x, e.y + (e.onTop ? -0.4 : 0.4), player.position.x, player.position.y, 8.8);
        sound(260, 0.08, "sawtooth", 160, 0.055);
      }
    }
    e.mesh.position.set(e.x, e.y, 0);

    for (const b of pBullets) {
      if (!b.active) continue;
      if (Math.abs(b.x - e.x) < e.radius + 0.55 && Math.abs(b.y - e.y) < e.radius + 0.35) {
        b.active = false;
        b.mesh.visible = false;
        e.hp--;
        if (e.hp <= 0) {
          e.alive = false;
          scene.remove(e.mesh);
          comboCount = Math.min(8, comboCount + 1);
          comboTimer = 1.1;
          shake = Math.max(shake, e.type === "cruiser" ? 0.16 : 0.07);
          const cols = e.type === "dart"
            ? [PALETTE.magenta, PALETTE.cyan, PALETTE.yellow]
            : [PALETTE.orange, PALETTE.yellow, PALETTE.red, PALETTE.magenta];
          burstExplosion(e.x, e.y, cols, e.type === "cruiser" ? 28 : 18, e.type === "cruiser" ? 3.8 : 2.5);
          noise(e.type === "cruiser" ? 0.22 : 0.13, 0.16, e.type === "cruiser" ? 750 : 1400);
          sound(420 + comboCount * 75, 0.09, "triangle", 680 + comboCount * 95, 0.09);
          break;
        } else {
          e.flash = 0.07;
          for (const o of e.origMats) o.mesh.material = hitFlashMat;
          spawnParticle(b.x, b.y, 0.1, -5, (Math.random() - 0.5) * 6, 0, PALETTE.yellow, 0.2);
          sound(980, 0.04, "square", 1320, 0.06);
        }
      }
    }
    if (!e.alive) continue;

    if (Math.hypot(e.x - player.position.x, e.y - player.position.y) < e.radius + 0.65) {
      e.alive = false;
      scene.remove(e.mesh);
      hurtPlayer();
      if (state !== "playing") return;
    }

    if (e.x < -HALF_W - 4) {
      e.alive = false;
      scene.remove(e.mesh);
    }
  }
  enemies = enemies.filter((e) => e.alive);

  for (const b of eBullets) {
    if (!b.active) continue;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.mesh.position.set(b.x, b.y, 0.15);
    if (Math.hypot(b.x - player.position.x, b.y - player.position.y) < 0.85) {
      b.active = false;
      b.mesh.visible = false;
      hurtPlayer();
      if (state !== "playing") return;
      continue;
    }
    if (b.x < -HALF_W - 2 || b.x > HALF_W + 2 || Math.abs(b.y) > HALF_H + 2) {
      b.active = false;
      b.mesh.visible = false;
    }
  }
}

function draw(dt: number) {
  tickSynthMusic();
  const activeAnim = state !== "paused";
  const t = performance.now() * 0.001;

  if (activeAnim) {
    const scrollMult = state === "playing" ? 1 : 0.45;
    bgTexture.offset.x += dt * 0.018 * scrollMult;
    planetGroup.rotation.y += dt * 0.05;
    planetRings.rotation.z += dt * 0.04;
    moonMesh.position.x = Math.cos(t * 0.18) * 10.5;
    moonMesh.position.y = Math.sin(t * 0.18) * 4.5 + 1.5;

    for (let i = 0; i < starSpeeds.length; i++) {
      starPositions[i * 3] -= starSpeeds[i] * dt * scrollMult;
      if (starPositions[i * 3] < -34) starPositions[i * 3] = 34;
    }
    starField.geometry.attributes.position.needsUpdate = true;

    for (let i = 0; i < dustPositions.length / 3; i++) {
      dustPositions[i * 3] -= 13.5 * dt * scrollMult;
      if (dustPositions[i * 3] < -24) {
        dustPositions[i * 3] = 24;
        dustPositions[i * 3 + 1] = ((i * 73) % 200) / 10 - 10;
      }
    }
    dustField.geometry.attributes.position.needsUpdate = true;

    for (const s of bgSpires) {
      s.position.x -= 2.4 * dt * scrollMult;
      if (s.position.x < -38) s.position.x += 74.4;
    }

    if (warpGate.visible) {
      gateRings.forEach((ring, i) => {
        ring.rotation.z += dt * (1.2 + i * 0.65) * (i % 2 === 0 ? 1 : -1);
      });
      gateCore.scale.setScalar(1 + Math.sin(t * 6) * 0.08);
    }

    if (player.visible) {
      const targetRoll = state === "playing" ? -playerVelY * 0.055 : Math.sin(t * 2.1) * 0.2;
      const targetPitch = state === "playing" ? playerVelY * 0.014 : 0;
      playerVisual.rotation.x = THREE.MathUtils.damp(playerVisual.rotation.x, targetRoll, 11, dt);
      playerVisual.rotation.z = THREE.MathUtils.damp(playerVisual.rotation.z, targetPitch, 11, dt);
      if (state === "title") player.position.y = Math.sin(t * 2.1) * 0.55;

      const thrustBoost = state === "playing" ? (isHeld("right") ? 1.45 : isHeld("left") ? 0.65 : 1.0) : 0.95;
      const flicker = thrustBoost + Math.sin(t * 48) * 0.16;
      flameL.scale.set(flicker, 1, 1);
      flameR.scale.set(flicker * 0.96, 1, 1);
      muzzleFlash.visible = muzzleTimer > 0 && state === "playing";
      if (muzzleFlash.visible) muzzleFlash.rotation.z += dt * 25;

      if (invulnTimer > 0 && state === "playing") {
        shieldHaloMat.opacity = 0.45 + Math.sin(t * 36) * 0.35;
        shieldHalo.scale.setScalar(1.0 + Math.sin(t * 24) * 0.06);
      } else {
        shieldHaloMat.opacity = THREE.MathUtils.damp(shieldHaloMat.opacity, 0, 10, dt);
      }

      thrustEmitAccum += dt;
      if (thrustEmitAccum >= 0.022) {
        thrustEmitAccum = 0;
        spawnParticle(
          player.position.x - 1.5,
          player.position.y + (Math.sin(t * 31) > 0 ? 0.16 : -0.16),
          0,
          -12 - Math.abs(Math.sin(t * 19)) * 4,
          Math.sin(t * 23) * 0.9,
          0,
          Math.sin(t * 17) > 0 ? PALETTE.cyan : PALETTE.orange,
          0.22,
        );
      }
    }

    for (let i = 0; i < MAX_PARTICLES; i++) {
      const p = particleData[i];
      if (!p.active) continue;
      p.age += dt;
      if (p.age >= p.life) {
        p.active = false;
        particlePos[i * 3 + 2] = -999;
      } else {
        particlePos[i * 3] += p.vx * dt;
        particlePos[i * 3 + 1] += p.vy * dt;
        particlePos[i * 3 + 2] += p.vz * dt;
      }
    }
    particleMesh.geometry.attributes.position.needsUpdate = true;
    particleMesh.geometry.attributes.color.needsUpdate = true;

    for (const r of shockRings) {
      if (!r.active) continue;
      r.age += dt;
      const k = r.age / r.maxAge;
      if (k >= 1) {
        r.active = false;
        r.mesh.visible = false;
      } else {
        r.mesh.scale.setScalar(0.5 + k * r.maxScale);
        r.mat.opacity = (1 - k) * 0.8;
      }
    }
  }

  const goalCamX = state === "playing" ? player.position.x * 0.05 : 0;
  const goalCamY = state === "playing" ? player.position.y * 0.08 : 0;
  camTargetX = THREE.MathUtils.damp(camTargetX, goalCamX, 5, dt);
  camTargetY = THREE.MathUtils.damp(camTargetY, goalCamY, 5, dt);
  camera.position.set(camTargetX, camTargetY, baseCamZ);
  camera.lookAt(camTargetX * 0.35, camTargetY * 0.35, 0);
}

function resized() {
  const w = window.innerWidth;
  const h = Math.max(1, window.innerHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
  composer.setSize(w, h);
  bloomPass.setSize(w, h);
  const vFov = THREE.MathUtils.degToRad(camera.fov);
  const distH = (PLAY_H / 2) / Math.tan(vFov / 2);
  const distW = (PLAY_W / 2) / (Math.tan(vFov / 2) * camera.aspect);
  baseCamZ = Math.max(distH, distW) * 1.03;
  camera.position.set(0, 0, baseCamZ);
  camera.lookAt(0, 0, 0);
}

// UI wiring
$("best").textContent = best === null ? "—" : formatProgress(best);
const muteBtn = $<HTMLButtonElement>("btn-mute");
const syncMute = () => { muteBtn.textContent = isMuted() ? "SFX OFF" : "SFX ON"; };
syncMute();
onMuteChange(syncMute);

$("btn-start").addEventListener("click", () => startRound());
$("btn-again").addEventListener("click", () => startRound());
$("btn-resume").addEventListener("click", () => show("playing"));
$("btn-restart-pause").addEventListener("click", () => startRound());
$("btn-title-help").addEventListener("click", () => { helpFrom = "title"; show("help"); });
$("btn-help").addEventListener("click", () => {
  if (state === "help") show(helpFrom);
  else { helpFrom = state === "playing" ? "paused" : state; show("help"); }
});
$("btn-help-close").addEventListener("click", () => show(helpFrom));
$("btn-pause").addEventListener("click", () => {
  if (state === "playing") show("paused");
  else if (state === "paused") show("playing");
});
muteBtn.addEventListener("click", () => { unlockSound(); toggleMute(); });

window.addEventListener("resize", resized);
window.addEventListener("keydown", (event) => {
  const all = Object.values(ACTIONS).flat() as readonly string[];
  if (all.includes(event.code)) event.preventDefault();
  if (!event.repeat) pressed.add(event.code);
  held.add(event.code);
  unlockSound();
});
window.addEventListener("keyup", (event) => held.delete(event.code));
window.addEventListener("blur", () => { held.clear(); pointerActive = false; });
document.addEventListener("visibilitychange", () => {
  if (document.hidden && state === "playing") show("paused");
});

renderer.domElement.addEventListener("pointerdown", (event) => {
  unlockSound();
  updatePointer(event);
  pointerActive = true;
});
renderer.domElement.addEventListener("pointermove", (event) => {
  if (pointerActive) updatePointer(event);
});
window.addEventListener("pointerup", () => { pointerActive = false; });
window.addEventListener("pointercancel", () => { pointerActive = false; });
renderer.domElement.addEventListener("contextmenu", (event) => event.preventDefault());

const clock = new THREE.Clock();
let accumulator = 0;

function frame() {
  const dt = Math.min(clock.getDelta(), 0.1);

  if (wasPressed("mute")) toggleMute();
  if (state === "help") {
    if (pressed.size) show(helpFrom);
  } else if (wasPressed("help") && state !== "playing") {
    helpFrom = state;
    show("help");
  } else if (state === "title" || state === "over" || state === "won") {
    if (wasPressed("action")) startRound();
  } else if (state === "paused") {
    if (wasPressed("pause")) show("playing");
  } else if (wasPressed("pause")) {
    show("paused");
  } else {
    accumulator += dt;
    for (let steps = 0; accumulator >= STEP && steps < 12 && state === "playing"; steps++) {
      update(STEP);
      accumulator -= STEP;
    }
  }
  if (state !== "playing") accumulator = 0;
  pressed.clear();

  draw(dt);
  $("score").textContent = formatProgress(score);
  shake = Math.max(0, shake - dt);
  const shakeX = (Math.random() - 0.5) * shake;
  const shakeY = (Math.random() - 0.5) * shake;
  camera.position.x += shakeX;
  camera.position.y += shakeY;
  composer.render();
  camera.position.x -= shakeX;
  camera.position.y -= shakeY;
}

void initPlatform().finally(() => {
  resized();
  reset();
  renderer.setAnimationLoop(frame);
});
