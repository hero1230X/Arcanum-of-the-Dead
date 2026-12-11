import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_UNDEAD_BATTLE_MERIT,
  MAX_UNDEAD_PROGRESSION_LENGTH,
  UNDEAD_PROGRESSION_PROPERTY,
  createInitialUndeadProgression,
  initializeUndeadProgression,
  readUndeadProgression,
  validateUndeadProgression,
  writeUndeadProgression,
} from "../behavior_pack/Arcanum_BP/scripts/core/undead-progression.js";
import { summonSkeletonWarrior } from "../behavior_pack/Arcanum_BP/scripts/core/army-service.js";
import { readArmyRegistry } from "../behavior_pack/Arcanum_BP/scripts/core/army-registry.js";

class FakeEntity {
  constructor() {
    this.id = "undead-1";
    this.isValid = true;
    this.properties = new Map();
    this.failRead = false;
    this.failWrite = false;
    this.failVerification = false;
  }
  getDynamicProperty(key) {
    if (this.failRead) throw new Error("read failed");
    if (this.failVerification && key === UNDEAD_PROGRESSION_PROPERTY) return undefined;
    return this.properties.get(key);
  }
  setDynamicProperty(key, value) {
    if (this.failWrite && key === UNDEAD_PROGRESSION_PROPERTY) {
      throw new Error("write failed");
    }
    this.properties.set(key, value);
  }
}

class FakeWorld {
  constructor() {
    this.properties = new Map();
  }
  getDynamicProperty(key) {
    return this.properties.get(key);
  }
  setDynamicProperty(key, value) {
    this.properties.set(key, value);
  }
}

class FakeUnit extends FakeEntity {
  constructor(id = "summoned-1") {
    super();
    this.id = id;
    this.typeId = "arcanum:skeleton_warrior";
    this.tags = new Set();
    this.events = [];
    this.removed = false;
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
  getComponent(id) {
    return id === "minecraft:tameable" ? this.tameable : undefined;
  }
  setDynamicProperty(key, value) {
    if (this.failProgressionWrite && key === UNDEAD_PROGRESSION_PROPERTY) {
      throw new Error("progression write failed");
    }
    this.properties.set(key, value);
  }
  addTag(tag) { this.tags.add(tag); }
  hasTag(tag) { return this.tags.has(tag); }
  triggerEvent(id) { this.events.push(id); }
  remove() { this.removed = true; this.isValid = false; }
}

class FakePlayer {
  constructor(id = "owner-1") {
    this.id = id;
    this.isValid = true;
    this.location = { x: 0, y: 64, z: 0 };
    this.spawned = [];
    this.dimension = {
      getBlock: ({ y }) => y < 64
        ? { isAir: false, isLiquid: false, isLiquidBlocking: () => true }
        : { isAir: true, isLiquid: false, isLiquidBlocking: () => false },
      spawnEntity: (_typeId, _location) => {
        const unit = new FakeUnit("summoned-" + (this.spawned.length + 1));
        if (this.failProgressionWrite) unit.failProgressionWrite = true;
        this.spawned.push(unit);
        return unit;
      },
    };
  }
  getViewDirection() { return { x: 0, y: 0, z: 1 }; }
}

test("new undead progression starts at Tier 1 Standard with no merit or branch", () => {
  assert.deepEqual(createInitialUndeadProgression(), {
    schemaVersion: 1,
    baseTier: "tier_1",
    rank: "standard",
    battleMerit: 0,
    evolutionPath: null,
    pendingNotifications: [],
  });
});

test("validates a complete initial progression record", () => {
  assert.deepEqual(validateUndeadProgression(createInitialUndeadProgression()), { ok: true });
});

test("rejects extra keys, missing keys, and unsupported schema versions", () => {
  const initial = createInitialUndeadProgression();
  assert.equal(validateUndeadProgression({ ...initial, extra: true }).error,
    "undead_progression_shape_invalid");
  const { pendingNotifications, ...missing } = initial;
  assert.equal(validateUndeadProgression(missing).error, "undead_progression_shape_invalid");
  assert.equal(validateUndeadProgression({ ...initial, schemaVersion: 99 }).error,
    "undead_progression_version_unsupported");
});

test("rejects invalid tiers, ranks, and merit values", () => {
  const initial = createInitialUndeadProgression();
  assert.equal(validateUndeadProgression({ ...initial, baseTier: "tier_0" }).error,
    "undead_progression_tier_invalid");
  assert.equal(validateUndeadProgression({ ...initial, rank: "initiate" }).error,
    "undead_progression_rank_invalid");
  assert.equal(validateUndeadProgression({ ...initial, battleMerit: -1 }).error,
    "undead_progression_merit_invalid");
  assert.equal(validateUndeadProgression({
    ...initial, battleMerit: MAX_UNDEAD_BATTLE_MERIT + 1,
  }).error, "undead_progression_merit_invalid");
  assert.equal(validateUndeadProgression({ ...initial, battleMerit: 1.5 }).error,
    "undead_progression_merit_invalid");
});

test("rank and merit must agree; an evolution path is only valid from Champion onward", () => {
  const initial = createInitialUndeadProgression();
  assert.equal(validateUndeadProgression({
    ...initial, battleMerit: 100,
  }).error, "undead_progression_rank_merit_mismatch");
  assert.equal(validateUndeadProgression({
    ...initial, evolutionPath: "grave_reaver",
  }).error, "undead_progression_path_before_champion");
  assert.deepEqual(validateUndeadProgression({
    ...initial,
    rank: "champion",
    battleMerit: 650,
    evolutionPath: "grave_reaver",
  }), { ok: true });
  assert.deepEqual(validateUndeadProgression({
    ...initial,
    rank: "legendary",
    battleMerit: MAX_UNDEAD_BATTLE_MERIT,
    evolutionPath: "oathbound_bulwark",
  }), { ok: true });
  assert.equal(validateUndeadProgression({
    ...initial,
    rank: "legendary",
    battleMerit: MAX_UNDEAD_BATTLE_MERIT,
  }).error, "undead_progression_rank_merit_mismatch");
});

test("pending rank notices are bounded, unique, and restricted to earned ranks", () => {
  const initial = createInitialUndeadProgression();
  assert.equal(validateUndeadProgression({
    ...initial, pendingNotifications: ["advanced", "advanced"],
  }).error, "undead_progression_notifications_invalid");
  assert.equal(validateUndeadProgression({
    ...initial, pendingNotifications: ["standard"],
  }).error, "undead_progression_notifications_invalid");
  assert.equal(validateUndeadProgression({
    ...initial, pendingNotifications: ["advanced", "elite", "champion", "legendary", "elite"],
  }).error, "undead_progression_notifications_invalid");
});

test("initialization writes once and subsequent initialization preserves earned state", () => {
  const entity = new FakeEntity();
  const first = initializeUndeadProgression(entity);
  assert.equal(first.ok, true);
  assert.equal(first.created, true);
  assert.deepEqual(readUndeadProgression(entity).progression, createInitialUndeadProgression());

  const champion = {
    ...createInitialUndeadProgression(),
    rank: "champion",
    battleMerit: 700,
    evolutionPath: "oathbound_bulwark",
    pendingNotifications: ["advanced", "elite", "champion"],
  };
  assert.equal(writeUndeadProgression(entity, champion).ok, true);
  const second = initializeUndeadProgression(entity);
  assert.equal(second.ok, true);
  assert.equal(second.created, false);
  assert.deepEqual(second.progression, champion);
});

test("missing records can be initialized, but malformed records are never overwritten", () => {
  const entity = new FakeEntity();
  entity.properties.set(UNDEAD_PROGRESSION_PROPERTY, "{broken");
  assert.equal(initializeUndeadProgression(entity).error, "undead_progression_json_invalid");
  assert.equal(entity.properties.get(UNDEAD_PROGRESSION_PROPERTY), "{broken");
});

test("read and write failures return errors without fabricating successful state", () => {
  const entity = new FakeEntity();
  entity.failRead = true;
  assert.equal(readUndeadProgression(entity).error, "undead_progression_read_failed");
  entity.failRead = false;
  entity.failWrite = true;
  assert.equal(writeUndeadProgression(entity, createInitialUndeadProgression()).error,
    "undead_progression_write_failed");
  entity.failWrite = false;
  entity.failVerification = true;
  assert.equal(writeUndeadProgression(entity, createInitialUndeadProgression()).error,
    "undead_progression_write_verification_failed");
});

test("oversized stored progression data fails closed without being changed", () => {
  const entity = new FakeEntity();
  const oversized = "x".repeat(MAX_UNDEAD_PROGRESSION_LENGTH + 1);
  entity.properties.set(UNDEAD_PROGRESSION_PROPERTY, oversized);
  assert.equal(readUndeadProgression(entity).error, "undead_progression_storage_invalid");
  assert.equal(entity.properties.get(UNDEAD_PROGRESSION_PROPERTY), oversized);
});

test("invalid entities and invalid writes are rejected", () => {
  assert.equal(readUndeadProgression(undefined).error, "undead_progression_entity_invalid");
  const entity = new FakeEntity();
  entity.isValid = false;
  assert.equal(initializeUndeadProgression(entity).error, "undead_progression_entity_invalid");
  const valid = new FakeEntity();
  assert.equal(writeUndeadProgression(valid, { nope: true }).error,
    "undead_progression_shape_invalid");
});

test("new Skeleton Warriors receive progression before their army registration commits", () => {
  const world = new FakeWorld();
  const player = new FakePlayer();
  const result = summonSkeletonWarrior(world, player);
  assert.equal(result.ok, true);
  assert.equal(readUndeadProgression(player.spawned[0]).ok, true);
  const registry = readArmyRegistry(world);
  assert.equal(registry.ok, true);
  assert.deepEqual(registry.registry.units, [
    { entityId: player.spawned[0].id, ownerId: player.id },
  ]);
});

test("failed progression initialization removes the summon and never registers it", () => {
  const world = new FakeWorld();
  const player = new FakePlayer();
  player.failProgressionWrite = true;
  const result = summonSkeletonWarrior(world, player);
  assert.equal(result.ok, false);
  assert.equal(result.error, "undead_progression_write_failed");
  assert.equal(player.spawned.length, 1);
  assert.equal(player.spawned[0].removed, true);
  const registry = readArmyRegistry(world);
  assert.equal(registry.ok, true);
  assert.deepEqual(registry.registry.units, []);
});
