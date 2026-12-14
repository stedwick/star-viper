import assert from "node:assert/strict";
import { describe, test } from "node:test";
import {
  buildWaveSchedule,
  formatProgress,
  HALF_H,
  LEVEL_LENGTH,
  levelProfile,
} from "../src/level.ts";

describe("Star Viper level profile", () => {
  test("stays open nebula at start and near the Warp Gate", () => {
    const start = levelProfile(20);
    assert.equal(start.active, false);
    assert.ok(start.topY > HALF_H);
    assert.ok(start.botY < -HALF_H);

    const end = levelProfile(LEVEL_LENGTH - 20);
    assert.equal(end.active, false);
  });

  test("forms a navigable prism canyon through the mid-stage", () => {
    for (let x = 140; x <= LEVEL_LENGTH - 110; x += 25) {
      const p = levelProfile(x);
      assert.equal(p.active, true);
      assert.ok(p.topY - p.botY >= 6.5, `corridor too tight at x=${x}: gap=${p.topY - p.botY}`);
    }
  });
});

describe("Star Viper wave schedule", () => {
  test("waves are ordered monotonically and finish before the Warp Gate", () => {
    const waves = buildWaveSchedule();
    assert.ok(waves.length >= 20);
    for (let i = 1; i < waves.length; i++) {
      assert.ok(waves[i].dist >= waves[i - 1].dist);
    }
    assert.ok(waves[waves.length - 1].dist < LEVEL_LENGTH - 40);
  });

  test("formats progress percentage cleanly", () => {
    assert.equal(formatProgress(0), "0%");
    assert.equal(formatProgress(47.9), "47%");
    assert.equal(formatProgress(120), "100%");
    assert.equal(formatProgress(-5), "0%");
  });
});
