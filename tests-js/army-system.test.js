import test from "node:test";
import { readProfile } from "../behavior_pack/Arcanum_BP/scripts/core/player-profile.js";
import assert from "node:assert/strict";
import {
  MAX_UNDEAD_PER_PLAYER,
  countOwnedUndead,
  createEmptyArmyRegistry,
  readArmyRegistry,
  registerArmyUnit,
  unregisterArmyUnit,
  validateArmyRegistry,
} from "../behavior_pack/Arcanum_BP/scripts/core/army-registry.js";
import {
  bindUndeadOwner,
  isUndeadOwnedBy,
} from "../behavior_pack/Arcanum_BP/scripts/core/army-ownership.js";
import {
  readArmyCommand,
  setArmyCommand,
} from "../behavior_pack/Arcanum_BP/scripts/core/army-commands.js";
import {
  commandNearestSkeletonWarrior,
  recordUndeadDeath,
  summonSkeletonWarrior,
} from "../behavior_pack/Arcanum_BP/scripts/core/army-service.js";

class FakeWorld {
  constructor() {
    this.properties = new Map();
    this.failWrites = false;
  }
  getDynamicProperty(key) {
    return this.properties.get(key);
  }
  setDynamicProperty(key, value) {
    if (this.failWrites) throw new Error("simulated world property failure");
    this.properties.set(key, value);
  }
}

class FakeUnit {
  constructor(id = "unit-1") {
    this.id = id;
    this.typeId = "arcanum:skeleton_warrior";
    this.isValid = true;
    this.tags = new Set();
    this.properties = new Map();
    this.removed = false;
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
  getComponent(id) {
    return id === "minecraft:tameable" ? this.tameable : undefined;
  }
  setDynamicProperty(key, value) {
    this.properties.set(key, value);
  }
  getDynamicProperty(key) {
    return this.properties.get(key);
  }
  addTag(tag) {
    this.tags.add(tag);
    return true;
  }
  hasTag(tag) {
    return this.tags.has(tag);
  }
  triggerEvent(eventId) {
    this.events.push(eventId);
    return true;
  }
  remove() {
    this.removed = true;
    this.isValid = false;
  }
}

class FakePlayer {
  constructor(id = "player-1", unit = undefined) {
    this.id = id;
    this.typeId = "minecraft:player";
    this.properties = new Map();
    this.messages = [];
    this.isValid = true;
    this.location = { x: 0, y: 64, z: 0 };
    this.spawned = [];
    this.hits = unit ? [{ entity: unit, distance: 3 }] : [];
    this.dimension = {
      blockedSpawn: false,
      getBlock: ({ x, y, z }) => {
        if (this.dimension.blockedSpawn) return { isAir: false, isLiquid: false, isLiquidBlocking: () => true };
        return y < 64
          ? { isAir: false, isLiquid: false, isLiquidBlocking: () => true }
          : { isAir: true, isLiquid: false, isLiquidBlocking: () => false };
      },
      spawnEntity: (identifier, location) => {
        this.spawned.push({ identifier, location });
        return new FakeUnit("summoned-" + this.spawned.length);
      },
    };
  }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) { this.properties.set(key, value); }
  sendMessage(message) { this.messages.push(message); }
  getViewDirection() {
    return { x: 0, y: 0, z: 1 };
  }
  getEntitiesFromViewDirection(options) {
    assert.equal(options.maxDistance, 10);
    return this.hits;
  }
}

function registerThree(world, ownerId) {
  for (let index = 1; index <= MAX_UNDEAD_PER_PLAYER; index += 1) {
    assert.equal(registerArmyUnit(world, "unit-" + index, ownerId).ok, true);
  }
}

test("empty registry validates and is initialized without destructive writes", () => {
  const world = new FakeWorld();
  const result = readArmyRegistry(world);
  assert.equal(result.ok, true);
  assert.equal(result.created, true);
  assert.deepEqual(result.registry, createEmptyArmyRegistry());
  assert.equal(world.properties.size, 0);
});

test("registry rejects invalid shape, duplicate IDs, and unsupported versions", () => {
  assert.equal(validateArmyRegistry({ ...createEmptyArmyRegistry(), extra: true }).ok, false);
  assert.equal(validateArmyRegistry({
    schemaVersion: 1,
    units: [
      { entityId: "same", ownerId: "owner" },
      { entityId: "same", ownerId: "owner" },
    ],
  }).error, "army_registry_duplicate_entity");
  assert.equal(validateArmyRegistry({ schemaVersion: 99, units: [] }).error, "army_registry_version_unsupported");
});

test("registry enforces the per-player cap and rejects duplicate entity IDs", () => {
  const world = new FakeWorld();
  registerThree(world, "owner-1");
  assert.equal(countOwnedUndead(world, "owner-1").count, 3);
  assert.equal(registerArmyUnit(world, "unit-4", "owner-1").error, "army_capacity_reached");
  assert.equal(registerArmyUnit(world, "unit-1", "owner-2").error, "army_entity_already_registered");
  assert.equal(countOwnedUndead(world, "owner-2").count, 0);
});

test("corrupt registry data fails closed and is never overwritten", () => {
  const world = new FakeWorld();
  world.properties.set("arcanum:army_registry", "{broken");
  assert.equal(readArmyRegistry(world).error, "army_registry_json_invalid");
  assert.equal(countOwnedUndead(world, "owner-1").error, "army_registry_json_invalid");
  assert.equal(world.properties.get("arcanum:army_registry"), "{broken");
});

test("unit owner binding verifies the engine tame-owner ID", () => {
  const unit = new FakeUnit();
  const player = new FakePlayer("owner-7");
  const result = bindUndeadOwner(unit, player);
  assert.equal(result.ok, true);
  assert.equal(isUndeadOwnedBy(unit, player), true);
  assert.equal(isUndeadOwnedBy(unit, new FakePlayer("owner-8")), false);
  assert.equal(unit.getDynamicProperty("arcanum:owner_id"), "owner-7");
  assert.equal(unit.getDynamicProperty("arcanum:command_mode"), "follow");
  assert.equal(unit.hasTag("arcanum:summoned_undead"), true);
  assert.equal(unit.events.at(-1), "arcanum:command_follow");
});

test("ownership binding rejects an entity without a tameable component", () => {
  const player = new FakePlayer();
  const unit = new FakeUnit();
  unit.getComponent = () => undefined;
  assert.equal(bindUndeadOwner(unit, player).error, "ownership_component_unavailable");
});

test("explicit Grimoire command transitions are authorized by both tame ownership and registry", () => {
  const world = new FakeWorld();
  const owner = new FakePlayer("owner-1");
  const stranger = new FakePlayer("owner-2");
  const unit = new FakeUnit();
  assert.equal(bindUndeadOwner(unit, owner).ok, true);
  assert.equal(setArmyCommand(world, unit, owner, "guard").error, "army_unit_not_registered");

  assert.equal(registerArmyUnit(world, unit.id, owner.id).ok, true);
  assert.equal(setArmyCommand(world, unit, stranger, "guard").error, "army_owner_mismatch");
  assert.equal(readArmyCommand(unit).command, "follow");
  assert.equal(setArmyCommand(world, unit, owner, "guard").command, "guard");
  assert.equal(setArmyCommand(world, unit, owner, "assault").command, "assault");
  assert.equal(setArmyCommand(world, unit, owner, "follow").command, "follow");
  assert.deepEqual(unit.events.slice(-3), [
    "arcanum:command_guard",
    "arcanum:command_assault",
    "arcanum:command_follow",
  ]);
});

test("Grimoire Raise Dead summons a persistent owned unit and registers it", () => {
  const world = new FakeWorld();
  const player = new FakePlayer("summoner-1");
  const result = summonSkeletonWarrior(world, player);
  assert.equal(result.ok, true);
  assert.equal(result.ownedCount, 1);
  assert.equal(player.spawned.length, 1);
  assert.equal(player.spawned[0].identifier, "arcanum:skeleton_warrior");
  assert.deepEqual(player.spawned[0].location, { x: 0, y: 64, z: 1.8 });
  assert.equal(countOwnedUndead(world, player.id).count, 1);
  assert.equal(readProfile(player).profile.schoolMastery.necromancy, 5);
  assert.equal(result.schoolMasteryRecorded, true);
});

test("summoning stops at the three-unit cap before spawning another entity", () => {
  const world = new FakeWorld();
  const player = new FakePlayer("summoner-2");
  registerThree(world, player.id);
  const result = summonSkeletonWarrior(world, player);
  assert.equal(result.error, "army_capacity_reached");
  assert.equal(player.spawned.length, 0);
});

test("failed world registry write removes the newly spawned unregistered unit", () => {
  const world = new FakeWorld();
  world.failWrites = true;
  const player = new FakePlayer("summoner-3");
  const result = summonSkeletonWarrior(world, player);
  assert.equal(result.error, "army_registry_write_failed");
  assert.equal(player.spawned.length, 1);
});

test("Grimoire orders only the nearest visible registered unit owned by the player", () => {
  const world = new FakeWorld();
  const owner = new FakePlayer("owner-3");
  const unit = new FakeUnit("guard-3");
  assert.equal(bindUndeadOwner(unit, owner).ok, true);
  assert.equal(registerArmyUnit(world, unit.id, owner.id).ok, true);
  owner.hits = [{ entity: unit, distance: 4 }];
  assert.equal(commandNearestSkeletonWarrior(world, owner, "guard").command, "guard");
  assert.equal(commandNearestSkeletonWarrior(world, owner, "assault").command, "assault");
});

test("entity death unregisters the unit so its capacity slot is freed", () => {
  const world = new FakeWorld();
  const unit = new FakeUnit("dead-unit");
  registerArmyUnit(world, unit.id, "owner-4");
  assert.deepEqual(recordUndeadDeath(world, unit), { ok: true, removed: true });
  assert.equal(countOwnedUndead(world, "owner-4").count, 0);
  assert.deepEqual(unregisterArmyUnit(world, unit.id), { ok: true, removed: false });
});

test("summoning rejects blocked spawn spaces instead of creating a unit inside blocks", () => {
  const world = new FakeWorld();
  const player = new FakePlayer("summoner-blocked");
  player.dimension.blockedSpawn = true;
  const result = summonSkeletonWarrior(world, player);
  assert.equal(result.error, "summon_location_invalid");
  assert.equal(player.spawned.length, 0);
});
