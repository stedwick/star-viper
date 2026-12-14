export const PLAY_W = 28;
export const PLAY_H = 16;
export const HALF_W = PLAY_W / 2;
export const HALF_H = PLAY_H / 2;
export const SCROLL_SPEED = 11;
export const LEVEL_LENGTH = 680;
export const MAX_SHIELDS = 3;

export interface CorridorProfile {
  topY: number;
  botY: number;
  active: boolean;
}

export type WaveDef =
  | { dist: number; kind: "darts"; count: number; y: number; amp: number; freq: number }
  | { dist: number; kind: "cruiser"; y: number }
  | { dist: number; kind: "turret"; onTop: boolean };

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v));
}

function smoothstep(x: number, min: number, max: number): number {
  if (x <= min) return 0;
  if (x >= max) return 1;
  const t = (x - min) / (max - min);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function levelProfile(x: number): CorridorProfile {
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

export function buildWaveSchedule(): WaveDef[] {
  return [
    // Intro open space (0..105)
    { dist: 16, kind: "darts", count: 4, y: 2.2, amp: 1.9, freq: 2.6 },
    { dist: 48, kind: "darts", count: 5, y: -2.0, amp: 2.1, freq: 2.7 },
    { dist: 80, kind: "darts", count: 5, y: 0.4, amp: 2.6, freq: 2.8 },

    // Prism Canyon (110..300)
    { dist: 118, kind: "cruiser", y: 1.5 },
    { dist: 152, kind: "darts", count: 5, y: -1.2, amp: 2.0, freq: 3.0 },
    { dist: 188, kind: "cruiser", y: -1.6 },
    { dist: 215, kind: "turret", onTop: false },
    { dist: 235, kind: "darts", count: 5, y: 1.4, amp: 1.8, freq: 3.1 },
    { dist: 272, kind: "turret", onTop: true },
    { dist: 282, kind: "cruiser", y: 0.2 },

    // Fortress Corridor (310..505)
    { dist: 320, kind: "darts", count: 6, y: 0, amp: 2.0, freq: 3.2 },
    { dist: 355, kind: "turret", onTop: false },
    { dist: 372, kind: "cruiser", y: 2.0 },
    { dist: 398, kind: "turret", onTop: true },
    { dist: 416, kind: "darts", count: 5, y: -1.0, amp: 1.9, freq: 3.2 },
    { dist: 448, kind: "cruiser", y: -1.8 },
    { dist: 456, kind: "cruiser", y: 1.8 },
    { dist: 488, kind: "turret", onTop: false },

    // Aurora Gauntlet (510..625)
    { dist: 518, kind: "darts", count: 6, y: 2.4, amp: 2.1, freq: 3.3 },
    { dist: 540, kind: "darts", count: 6, y: -2.4, amp: 2.1, freq: 3.3 },
    { dist: 572, kind: "turret", onTop: true },
    { dist: 584, kind: "cruiser", y: 0 },
    { dist: 612, kind: "cruiser", y: 2.5 },
    { dist: 616, kind: "cruiser", y: -2.5 },
  ];
}

export function formatProgress(value: number): string {
  return `${Math.min(100, Math.max(0, Math.floor(value)))}%`;
}
