import test from "node:test";
import assert from "node:assert/strict";
import { applyUndeadVisualRank, getUndeadVisualRank } from "../behavior_pack/Arcanum_BP/scripts/core/undead-visual-rank.js";
import { awardUndeadBattleMerit } from "../behavior_pack/Arcanum_BP/scripts/core/undead-battle-merit.js";
import { createInitialUndeadProgression, writeUndeadProgression } from "../behavior_pack/Arcanum_BP/scripts/core/undead-progression.js";

class FakeEntity {
  constructor() { this.id = "visual-undead"; this.isValid = true; this.properties = new Map(); this.events = []; }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) { this.properties.set(key, value); }
  triggerEvent(eventId) { this.events.push(eventId); }
}

test("progression ranks map to implemented visual tiers", () => {
  assert.equal(getUndeadVisualRank("standard"), "standard");
  assert.equal(getUndeadVisualRank("advanced"), "advanced");
  assert.equal(getUndeadVisualRank("elite"), "elite");
  assert.equal(getUndeadVisualRank("champion"), "elite");
  assert.equal(getUndeadVisualRank("legendary"), "elite");
  assert.equal(getUndeadVisualRank("unknown"), undefined);
});

test("visual dispatch validates rank and entity", () => {
  const entity = new FakeEntity();
  assert.equal(applyUndeadVisualRank(entity, "unknown").error, "undead_visual_rank_invalid");
  assert.equal(applyUndeadVisualRank({ isValid: false, triggerEvent() {} }, "elite").error,
    "undead_visual_entity_invalid");
  assert.deepEqual(applyUndeadVisualRank(entity, "advanced"), {
    ok: true, event: "arcanum:visual_rank_advanced", visualRank: "advanced",
  });
});

test("Battle Merit rank advancement dispatches the corresponding entity events", () => {
  const entity = new FakeEntity();
  assert.equal(writeUndeadProgression(entity, createInitialUndeadProgression()).ok, true);
  const advanced = awardUndeadBattleMerit(entity, 100);
  assert.equal(advanced.newRank, "advanced");
  assert.equal(advanced.visualSync.visualRank, "advanced");
  const elite = awardUndeadBattleMerit(entity, 200);
  assert.equal(elite.newRank, "elite");
  assert.equal(elite.visualSync.visualRank, "elite");
  assert.deepEqual(entity.events, [
    "arcanum:visual_rank_advanced",
    "arcanum:visual_rank_elite",
  ]);
});
