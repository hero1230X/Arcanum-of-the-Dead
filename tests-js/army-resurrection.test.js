import test from "node:test";
import assert from "node:assert/strict";
import {
  SKELETON_WARRIOR_RESURRECTION_COST,
  recordUndeadDeath,
  resurrectSkeletonWarrior,
} from "../behavior_pack/Arcanum_BP/scripts/core/army-service.js";
import { bindUndeadOwner } from "../behavior_pack/Arcanum_BP/scripts/core/army-ownership.js";
import { countOwnedUndead, registerArmyUnit } from "../behavior_pack/Arcanum_BP/scripts/core/army-registry.js";
import { recordArmyDeath, listArmyMemorialRecords } from "../behavior_pack/Arcanum_BP/scripts/core/army-memorial.js";
import { readUndeadProgression, writeUndeadProgression } from "../behavior_pack/Arcanum_BP/scripts/core/undead-progression.js";
import { createDefaultProfile, readProfile } from "../behavior_pack/Arcanum_BP/scripts/core/player-profile.js";

class FakeUnit {
  constructor(id, dimension, location = { x: 0, y: 64, z: 0 }) {
    this.id = id;
    this.typeId = "arcanum:skeleton_warrior";
    this.dimension = dimension;
    this.location = location;
    this.nameTag = "Skeleton Warrior";
    this.isValid = true;
    this.properties = new Map();
    this.tags = new Set();
    this.events = [];
    this.tameable = {
      isTamed: false,
      tamedToPlayerId: undefined,
      tame: (player) => {
        this.tameable.isTamed = true;
        this.tameable.tamedToPlayerId = player.id;
        return true;
      },
    };
  }
  getComponent(id) { return id === "minecraft:tameable" ? this.tameable : undefined; }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) {
    if (this.failProgressionWrite && key === "arcanum:undead_progression") throw new Error("progression write failed");
    this.properties.set(key, value);
  }
  addTag(tag) { this.tags.add(tag); return true; }
  hasTag(tag) { return this.tags.has(tag); }
  triggerEvent(eventId) { this.events.push(eventId); return true; }
  remove() { this.isValid = false; }
}

class FakeDimension {
  constructor(id, world) { this.id = id; this.world = world; this.entities = []; this.spawnCount = 0; }
  getBlock({ y }) {
    return y < 64
      ? { isAir: false, isLiquid: false, isLiquidBlocking: () => true }
      : { isAir: true, isLiquid: false, isLiquidBlocking: () => false };
  }
  spawnEntity(typeId, location) {
    this.spawnCount += 1;
    const unit = new FakeUnit("resurrected-" + this.spawnCount, this, location);
    if (this.world.failProgressionWrite) unit.failProgressionWrite = true;
    unit.typeId = typeId;
    this.entities.push(unit);
    return unit;
  }
  getEntities(filter) {
    return this.entities.filter((entity) => entity.isValid && entity.typeId === filter.type);
  }
}

class FakeWorld {
  constructor() {
    this.properties = new Map();
    this.time = 24000;
    this.memorialWrites = 0;
    this.failProgressionWrite = false;
    this.failMemorialWriteAt = null;
    this.failRegistryWrites = false;
    this.dimensions = {
      overworld: new FakeDimension("overworld", this),
      nether: new FakeDimension("nether", this),
      the_end: new FakeDimension("the_end", this),
    };
  }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) {
    if (key === "arcanum:army_registry" && this.failRegistryWrites) throw new Error("registry write failed");
    if (key === "arcanum:army_memorial") {
      this.memorialWrites += 1;
      if (this.failMemorialWriteAt === this.memorialWrites) throw new Error("memorial write failed");
    }
    this.properties.set(key, value);
  }
  getAbsoluteTime() { return this.time; }
  getDimension(id) { return this.dimensions[id]; }
}

class FakePlayer {
  constructor(world, id = "owner-1", energy = 50) {
    this.id = id;
    this.typeId = "minecraft:player";
    this.isValid = true;
    this.location = { x: 0, y: 64, z: 0 };
    this.dimension = world.getDimension("overworld");
    const profile = { ...createDefaultProfile(), necroticEnergy: energy };
    this.properties = new Map([["arcanum:player_profile", JSON.stringify(profile)]]);
  }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) { this.properties.set(key, value); }
  getViewDirection() { return { x: 0, y: 0, z: 1 }; }
  sendMessage() {}
}

const evolved = {
  schemaVersion: 1,
  baseTier: "tier_1",
  rank: "legendary",
  battleMerit: 1000,
  evolutionPath: "grave_reaver",
  pendingNotifications: ["advanced", "elite", "champion", "legendary"],
};

function createFallenWarrior(world, player, id = "fallen-1", progression = evolved) {
  const unit = new FakeUnit(id, player.dimension, { x: 14, y: 70, z: -8 });
  unit.nameTag = "Soulrender Veteran";
  assert.equal(bindUndeadOwner(unit, player).ok, true);
  assert.equal(writeUndeadProgression(unit, progression).ok, true);
  assert.equal(registerArmyUnit(world, unit.id, player.id).ok, true);
  const death = recordUndeadDeath(world, unit);
  assert.deepEqual(death, { ok: true, removed: true, memorialRecorded: true });
  return unit;
}

test("resurrection restores the exact Merit rank, permanent path, ownership, and registry entry", () => {
  const world = new FakeWorld();
  const player = new FakePlayer(world);
  const fallen = createFallenWarrior(world, player);
  const result = resurrectSkeletonWarrior(world, player, fallen.id);
  assert.equal(result.ok, true);
  assert.equal(result.resurrected, true);
  assert.equal(result.recovered, false);
  assert.equal(result.necroticEnergySpent, SKELETON_WARRIOR_RESURRECTION_COST);
  const unit = world.getDimension("overworld").getEntities({ type: "arcanum:skeleton_warrior" })[0];
  assert.ok(unit);
  assert.equal(unit.nameTag, "Soulrender Veteran");
  assert.deepEqual(readUndeadProgression(unit).progression, evolved);
  assert.equal(unit.events.includes("arcanum:visual_rank_legendary_soulrender_knight"), true);
  assert.equal(countOwnedUndead(world, player.id).count, 1);
  assert.equal(readProfile(player).profile.necroticEnergy, 50 - SKELETON_WARRIOR_RESURRECTION_COST);
  assert.equal(listArmyMemorialRecords(world, player.id).records.length, 0);
});

test("insufficient Necrotic Energy leaves the memorial intact and spawns nothing", () => {
  const world = new FakeWorld();
  const player = new FakePlayer(world, "owner-1", 10);
  const fallen = createFallenWarrior(world, player);
  const result = resurrectSkeletonWarrior(world, player, fallen.id);
  assert.equal(result.error, "army_resurrection_energy_insufficient");
  assert.equal(world.getDimension("overworld").spawnCount, 0);
  assert.equal(readProfile(player).profile.necroticEnergy, 10);
  assert.equal(listArmyMemorialRecords(world, player.id).records.length, 1);
});

test("resurrection respects the three-unit capacity before spending energy", () => {
  const world = new FakeWorld();
  const player = new FakePlayer(world);
  const fallen = createFallenWarrior(world, player);
  for (let i = 0; i < 3; i += 1) {
    assert.equal(registerArmyUnit(world, "active-" + i, player.id).ok, true);
  }
  const result = resurrectSkeletonWarrior(world, player, fallen.id);
  assert.equal(result.error, "army_capacity_reached");
  assert.equal(world.getDimension("overworld").spawnCount, 0);
  assert.equal(readProfile(player).profile.necroticEnergy, 50);
  assert.equal(listArmyMemorialRecords(world, player.id).records.length, 1);
});

test("failed progression restoration removes the entity and refunds Necrotic Energy", () => {
  const world = new FakeWorld();
  const player = new FakePlayer(world);
  const fallen = createFallenWarrior(world, player);
  world.failProgressionWrite = true;
  const result = resurrectSkeletonWarrior(world, player, fallen.id);
  assert.equal(result.error, "undead_progression_write_failed");
  assert.equal(world.getDimension("overworld").spawnCount, 1);
  assert.equal(world.getDimension("overworld").entities[0].isValid, false);
  assert.equal(readProfile(player).profile.necroticEnergy, 50);
  assert.equal(listArmyMemorialRecords(world, player.id).records[0].resurrectionEntityId, null);
});

test("a failed registry commit preserves a reserved entity and retries without a second charge", () => {
  const world = new FakeWorld();
  const player = new FakePlayer(world);
  const fallen = createFallenWarrior(world, player);
  world.failRegistryWrites = true;
  const first = resurrectSkeletonWarrior(world, player, fallen.id);
  assert.equal(first.error, "army_resurrection_recovery_pending");
  assert.equal(world.getDimension("overworld").spawnCount, 1);
  assert.equal(world.getDimension("overworld").entities[0].isValid, true);
  assert.equal(readProfile(player).profile.necroticEnergy, 50 - SKELETON_WARRIOR_RESURRECTION_COST);
  assert.equal(listArmyMemorialRecords(world, player.id).records[0].resurrectionEntityId, "resurrected-1");

  world.failRegistryWrites = false;
  const second = resurrectSkeletonWarrior(world, player, fallen.id);
  assert.equal(second.ok, true);
  assert.equal(second.recovered, true);
  assert.equal(world.getDimension("overworld").spawnCount, 1);
  assert.equal(countOwnedUndead(world, player.id).count, 1);
  assert.equal(readProfile(player).profile.necroticEnergy, 50 - SKELETON_WARRIOR_RESURRECTION_COST);
  assert.equal(listArmyMemorialRecords(world, player.id).records.length, 0);
});

test("a failed memorial cleanup is reconciled without spawning or charging twice", () => {
  const world = new FakeWorld();
  const player = new FakePlayer(world);
  const fallen = createFallenWarrior(world, player);
  world.failMemorialWriteAt = world.memorialWrites + 2;
  const first = resurrectSkeletonWarrior(world, player, fallen.id);
  assert.equal(first.error, "army_memorial_cleanup_failed");
  assert.equal(world.getDimension("overworld").spawnCount, 1);
  assert.equal(readProfile(player).profile.necroticEnergy, 50 - SKELETON_WARRIOR_RESURRECTION_COST);
  world.failMemorialWriteAt = null;
  const second = resurrectSkeletonWarrior(world, player, fallen.id);
  assert.equal(second.ok, true);
  assert.equal(second.recovered, true);
  assert.equal(world.getDimension("overworld").spawnCount, 1);
  assert.equal(readProfile(player).profile.necroticEnergy, 50 - SKELETON_WARRIOR_RESURRECTION_COST);
  assert.equal(listArmyMemorialRecords(world, player.id).records.length, 0);
});

test("a resurrected warrior's later death replaces its old memorial instead of duplicating it", () => {
  const world = new FakeWorld();
  const player = new FakePlayer(world);
  const fallen = createFallenWarrior(world, player);
  world.failMemorialWriteAt = world.memorialWrites + 2;
  const first = resurrectSkeletonWarrior(world, player, fallen.id);
  assert.equal(first.error, "army_memorial_cleanup_failed");
  const restored = world.getDimension("overworld").getEntities({ type: "arcanum:skeleton_warrior" })[0];
  world.failMemorialWriteAt = null;
  const death = recordUndeadDeath(world, restored);
  assert.equal(death.ok, true);
  assert.equal(death.memorialRecorded, true);
  const records = listArmyMemorialRecords(world, player.id).records;
  assert.equal(records.length, 1);
  assert.equal(records[0].recordId, restored.id);
  assert.notEqual(records[0].recordId, fallen.id);
  assert.deepEqual(
    { rank: records[0].rank, merit: records[0].battleMerit, path: records[0].evolutionPath },
    { rank: "legendary", merit: 1000, path: "grave_reaver" },
  );
});

test("another player cannot inspect or resurrect a memorial record", () => {
  const world = new FakeWorld();
  const owner = new FakePlayer(world, "owner-1");
  const stranger = new FakePlayer(world, "owner-2");
  const fallen = createFallenWarrior(world, owner);
  const result = resurrectSkeletonWarrior(world, stranger, fallen.id);
  assert.equal(result.error, "army_memorial_record_not_found");
  assert.equal(world.getDimension("overworld").spawnCount, 0);
  assert.equal(readProfile(stranger).profile.necroticEnergy, 50);
});
