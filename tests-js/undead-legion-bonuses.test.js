import test from "node:test";
import assert from "node:assert/strict";
import {
  calculateLegionResonance,
  LEGION_RESONANCE_RADIUS,
  UNDEAD_RECOVERY_INTERVAL_TICKS,
  UNDEAD_COMBAT_RECOVERY_DELAY_TICKS,
} from "../behavior_pack/Arcanum_BP/scripts/core/undead-legion-bonuses.js";

test("isolated undead receive baseline passive recovery", () => {
  assert.deepEqual(calculateLegionResonance(0), {
    ok: true, allies: 0, recoveryPerInterval: 1, resistance: false, strength: false,
  });
});

test("one nearby allied undead grants resistance and doubles recovery", () => {
  assert.deepEqual(calculateLegionResonance(1), {
    ok: true, allies: 1, recoveryPerInterval: 2, resistance: true, strength: false,
  });
});

test("two or more nearby allied undead grant resistance, strength, and capped recovery", () => {
  assert.deepEqual(calculateLegionResonance(2), {
    ok: true, allies: 2, recoveryPerInterval: 3, resistance: true, strength: true,
  });
  assert.deepEqual(calculateLegionResonance(20), calculateLegionResonance(2));
});

test("legion bonus ranges and recovery timing are bounded", () => {
  assert.equal(LEGION_RESONANCE_RADIUS, 8);
  assert.equal(UNDEAD_RECOVERY_INTERVAL_TICKS, 200);
  assert.equal(UNDEAD_COMBAT_RECOVERY_DELAY_TICKS, 100);
  assert.equal(calculateLegionResonance(-1).ok, false);
  assert.equal(calculateLegionResonance(1.5).ok, false);
});
