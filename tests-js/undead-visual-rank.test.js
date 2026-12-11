import test from "node:test";
import assert from "node:assert/strict";
import { applyUndeadVisualRank, getUndeadVisualRank } from "../behavior_pack/Arcanum_BP/scripts/core/undead-visual-rank.js";
import { awardUndeadBattleMerit } from "../behavior_pack/Arcanum_BP/scripts/core/undead-battle-merit.js";
import { createInitialUndeadProgression, selectUndeadEvolution, writeUndeadProgression } from "../behavior_pack/Arcanum_BP/scripts/core/undead-progression.js";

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
  assert.equal(getUndeadVisualRank("champion"), "champion");
  assert.equal(getUndeadVisualRank("legendary", "oathbound_bulwark"), "oathbound_bulwark");
  assert.equal(getUndeadVisualRank("legendary", "grave_reaver"), "grave_reaver");
  assert.equal(getUndeadVisualRank("legendary"), undefined);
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
  assert.equal(applyUndeadVisualRank(entity, "legendary").error, "undead_visual_rank_invalid");
  assert.equal(applyUndeadVisualRank(entity, "legendary", "oathbound_bulwark").visualRank, "oathbound_bulwark");
  assert.equal(applyUndeadVisualRank(entity, "legendary", "grave_reaver").visualRank, "grave_reaver");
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

test("evolution selection is locked until Champion and only one path can be chosen", () => {
  const entity = new FakeEntity();
  assert.equal(writeUndeadProgression(entity, createInitialUndeadProgression()).ok, true);
  assert.equal(selectUndeadEvolution(entity, "oathbound_bulwark").error, "undead_progression_champion_required");
  const champion = { ...createInitialUndeadProgression(), battleMerit: 650, rank: "champion" };
  assert.equal(writeUndeadProgression(entity, champion).ok, true);
  const chosen = selectUndeadEvolution(entity, "oathbound_bulwark");
  assert.equal(chosen.ok, true);
  assert.equal(chosen.progression.rank, "champion");
  assert.equal(chosen.progression.evolutionPath, "oathbound_bulwark");
  assert.equal(selectUndeadEvolution(entity, "grave_reaver").error, "undead_progression_evolution_already_selected");
});
