import test from "node:test";
import assert from "node:assert/strict";
import {
  DAMAGE_MERIT_PER_POINTS,
  KILL_PARTICIPATION_MERIT,
  MAX_DAMAGE_MERIT_PER_TARGET,
  MAX_MERIT_PER_UNIT_PER_TARGET,
  SUMMONER_DEFENSE_MERIT,
  acknowledgeRankNotification,
  awardUndeadBattleMerit,
  clearUndeadCombatContributions,
  getRankThresholds,
  getUndeadRankForMerit,
  pendingRankNotificationMessage,
  recordSummonerDefense,
  recordUndeadDamage,
  recordUndeadKillParticipation,
} from "../behavior_pack/Arcanum_BP/scripts/core/undead-battle-merit.js";
import {
  createInitialUndeadProgression,
  readUndeadProgression,
  writeUndeadProgression,
  UNDEAD_PROGRESSION_PROPERTY,
} from "../behavior_pack/Arcanum_BP/scripts/core/undead-progression.js";
import { registerArmyUnit } from "../behavior_pack/Arcanum_BP/scripts/core/army-registry.js";

class FakeWorld {
  constructor() { this.properties = new Map(); }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) { this.properties.set(key, value); }
}
class FakeEntity {
  constructor(id, typeId = "arcanum:skeleton_warrior", families = []) {
    this.id = id;
    this.typeId = typeId;
    this.isValid = true;
    this.nameTag = id;
    this.families = new Set(families);
    this.properties = new Map();
  }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) { this.properties.set(key, value); }
  matches(query) { return (query.families || []).some((family) => this.families.has(family)); }
}
function ownedWarrior(world, ownerId, id) {
  const unit = new FakeEntity(id);
  unit.setDynamicProperty("arcanum:owner_id", ownerId);
  registerArmyUnit(world, id, ownerId);
  writeUndeadProgression(unit, createInitialUndeadProgression());
  return unit;
}
function hostile(id) { return new FakeEntity(id, "minecraft:zombie", ["monster"]); }
function giveMeritAt(entity, merit, path = null) {
  const rank = getUndeadRankForMerit(merit, path).rank;
  return writeUndeadProgression(entity, {
    ...createInitialUndeadProgression(),
    rank,
    battleMerit: merit,
    evolutionPath: path,
  });
}

test("rank thresholds are cumulative and branch-gated for Legendary", () => {
  assert.deepEqual(getRankThresholds(), {
    advanced: 100, elite: 300, champion: 650, legendary: 1000,
  });
  assert.equal(getUndeadRankForMerit(99).rank, "standard");
  assert.equal(getUndeadRankForMerit(100).rank, "advanced");
  assert.equal(getUndeadRankForMerit(300).rank, "elite");
  assert.equal(getUndeadRankForMerit(650).rank, "champion");
  assert.equal(getUndeadRankForMerit(1000).rank, "champion");
  assert.equal(getUndeadRankForMerit(1000, "grave_reaver").rank, "legendary");
  assert.equal(getUndeadRankForMerit(1001).ok, false);
});

test("Battle Merit awards persist and rank advancement is automatic", () => {
  const entity = new FakeEntity("unit");
  writeUndeadProgression(entity, createInitialUndeadProgression());
  const first = awardUndeadBattleMerit(entity, 99);
  assert.equal(first.ok, true);
  assert.equal(first.progression.rank, "standard");
  const advanced = awardUndeadBattleMerit(entity, 1);
  assert.equal(advanced.progression.rank, "advanced");
  assert.equal(advanced.advanced, true);
  assert.deepEqual(advanced.progression.pendingNotifications, ["advanced"]);
  const elite = awardUndeadBattleMerit(entity, 200);
  assert.equal(elite.progression.rank, "elite");
  assert.deepEqual(elite.progression.pendingNotifications, ["advanced", "elite"]);
  const champion = awardUndeadBattleMerit(entity, 350);
  assert.equal(champion.progression.rank, "champion");
  assert.deepEqual(champion.progression.pendingNotifications, ["advanced", "elite", "champion"]);
});

test("merit is capped and does not create duplicate rank notices", () => {
  const entity = new FakeEntity("unit");
  writeUndeadProgression(entity, createInitialUndeadProgression());
  assert.equal(awardUndeadBattleMerit(entity, 1000).progression.battleMerit, 1000);
  const second = awardUndeadBattleMerit(entity, 10);
  assert.equal(second.awarded, 0);
  assert.deepEqual(readUndeadProgression(entity).progression.pendingNotifications,
    ["advanced", "elite", "champion"]);
});

test("at Champion, reaching 1000 merit waits for an evolution choice before Legendary", () => {
  const entity = new FakeEntity("unit");
  giveMeritAt(entity, 990);
  const result = awardUndeadBattleMerit(entity, 10);
  assert.equal(result.progression.rank, "champion");
  assert.equal(result.progression.evolutionPath, null);
  assert.equal(result.progression.pendingNotifications.includes("legendary"), false);
  const evolved = {
    ...result.progression,
    evolutionPath: "oathbound_bulwark",
    rank: "legendary",
    pendingNotifications: [...result.progression.pendingNotifications, "legendary"],
  };
  assert.equal(writeUndeadProgression(entity, evolved).ok, true);
});

test("damage contribution awards one Merit per three actual damage, capped per target", () => {
  clearUndeadCombatContributions();
  const world = new FakeWorld();
  const unit = ownedWarrior(world, "owner", "unit-1");
  const target = hostile("target-1");
  assert.equal(recordUndeadDamage(world, unit, target, 2).awarded, 0);
  assert.equal(recordUndeadDamage(world, unit, target, 1).awarded, 1);
  assert.equal(recordUndeadDamage(world, unit, target, 9).awarded, 3);
  assert.equal(recordUndeadDamage(world, unit, target, 99).awarded, 2);
  assert.equal(recordUndeadDamage(world, unit, target, 99).awarded, 0);
  assert.equal(readUndeadProgression(unit).progression.battleMerit, MAX_DAMAGE_MERIT_PER_TARGET);
  assert.equal(DAMAGE_MERIT_PER_POINTS, 3);
});

test("non-monsters, unregistered undead, and invalid damage cannot award merit", () => {
  clearUndeadCombatContributions();
  const world = new FakeWorld();
  const unit = ownedWarrior(world, "owner", "unit-1");
  assert.equal(recordUndeadDamage(world, unit, new FakeEntity("cow", "minecraft:cow", ["animal"]), 12).awarded, 0);
  assert.equal(recordUndeadDamage(world, new FakeEntity("stray"), hostile("mob"), 12).awarded, 0);
  assert.equal(recordUndeadDamage(world, unit, hostile("mob-2"), -1).awarded, 0);
  assert.equal(readUndeadProgression(unit).progression.battleMerit, 0);
});

test("kill participation awards only the top damage contributor and only once", () => {
  clearUndeadCombatContributions();
  const world = new FakeWorld();
  const first = ownedWarrior(world, "owner", "first");
  const second = ownedWarrior(world, "owner", "second");
  const target = hostile("mob");
  recordUndeadDamage(world, first, target, 12);
  recordUndeadDamage(world, second, target, 6);
  const result = recordUndeadKillParticipation(world, target, second);
  assert.equal(result.awarded, KILL_PARTICIPATION_MERIT);
  assert.equal(readUndeadProgression(first).progression.battleMerit, 4 + KILL_PARTICIPATION_MERIT);
  assert.equal(readUndeadProgression(second).progression.battleMerit, 2);
  assert.equal(recordUndeadKillParticipation(world, target, first).awarded, 0);
});

test("summoner-defense bonus requires prior damage contribution to the same hostile", () => {
  clearUndeadCombatContributions();
  const world = new FakeWorld();
  const unit = ownedWarrior(world, "owner", "unit-1");
  const owner = new FakeEntity("owner", "minecraft:player");
  const attacker = hostile("mob");
  assert.equal(recordSummonerDefense(world, owner, attacker).awarded, 0);
  recordUndeadDamage(world, unit, attacker, 9);
  const defense = recordSummonerDefense(world, owner, attacker);
  assert.equal(defense.awarded, SUMMONER_DEFENSE_MERIT);
  assert.equal(recordSummonerDefense(world, owner, attacker).awarded, 0);
  assert.equal(readUndeadProgression(unit).progression.battleMerit, 5);
});

test("per-target contribution cannot exceed ten merit including defense and kill", () => {
  clearUndeadCombatContributions();
  const world = new FakeWorld();
  const unit = ownedWarrior(world, "owner", "unit-1");
  const owner = new FakeEntity("owner", "minecraft:player");
  const attacker = hostile("mob");
  recordUndeadDamage(world, unit, attacker, 99);
  recordSummonerDefense(world, owner, attacker);
  recordUndeadKillParticipation(world, attacker);
  assert.equal(readUndeadProgression(unit).progression.battleMerit,
    MAX_MERIT_PER_UNIT_PER_TARGET);
});

test("PvP and undead-on-undead hits never award Battle Merit", () => {
  clearUndeadCombatContributions();
  const world = new FakeWorld();
  const unit = ownedWarrior(world, "owner", "unit-1");
  const player = new FakeEntity("player", "minecraft:player", ["player"]);
  const otherUndead = new FakeEntity("undead", "arcanum:skeleton_warrior", ["arcanum_undead"]);
  assert.equal(recordUndeadDamage(world, unit, player, 30).awarded, 0);
  assert.equal(recordUndeadDamage(world, unit, otherUndead, 30).awarded, 0);
});

test("rank notifications are descriptive and acknowledged exactly once", () => {
  const entity = new FakeEntity("Grave Sentinel");
  entity.nameTag = "Grave Sentinel";
  writeUndeadProgression(entity, {
    ...createInitialUndeadProgression(),
    rank: "champion",
    battleMerit: 650,
    pendingNotifications: ["champion"],
  });
  assert.match(pendingRankNotificationMessage(entity, "champion"), /evolution choices.*Grimoire/);
  assert.equal(acknowledgeRankNotification(entity, "champion").acknowledged, true);
  assert.equal(acknowledgeRankNotification(entity, "champion").acknowledged, false);
  assert.deepEqual(readUndeadProgression(entity).progression.pendingNotifications, []);
});

test("rank notification formatter rejects unknown rank labels", () => {
  assert.equal(pendingRankNotificationMessage(new FakeEntity("unit"), "invalid"), undefined);
});
