import test from "node:test";
import assert from "node:assert/strict";
import {
  commandAllOwnedSkeletonWarriors,
  dismissOwnedSkeletonWarrior,
  findLoadedOwnedSkeletonWarriors,
  recallOwnedSkeletonWarriors,
} from "../behavior_pack/Arcanum_BP/scripts/core/army-service.js";
import {
  countOwnedUndead,
  registerArmyUnit,
} from "../behavior_pack/Arcanum_BP/scripts/core/army-registry.js";
import { bindUndeadOwner } from "../behavior_pack/Arcanum_BP/scripts/core/army-ownership.js";
import { readArmyCommand } from "../behavior_pack/Arcanum_BP/scripts/core/army-commands.js";

class FakeWorld {
  constructor() {
    this.properties = new Map();
    this.dimensions = {
      overworld: [],
      nether: [],
      the_end: [],
    };
  }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) { this.properties.set(key, value); }
  getDimension(id) {
    return { getEntities: (filter) => this.dimensions[id].filter((entity) => entity.typeId === filter.type) };
  }
}

class FakeUnit {
  constructor(id) {
    this.id = id;
    this.typeId = "arcanum:skeleton_warrior";
    this.isValid = true;
    this.properties = new Map();
    this.tags = new Set();
    this.events = [];
    this.failRemove = false;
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
  setDynamicProperty(key, value) { this.properties.set(key, value); }
  addTag(tag) { this.tags.add(tag); return true; }
  hasTag(tag) { return this.tags.has(tag); }
  triggerEvent(id) { this.events.push(id); return true; }
  remove() {
    if (this.failRemove) throw new Error("simulated remove failure");
    this.isValid = false;
  }
}

class FakePlayer {
  constructor(id) {
    this.id = id;
    this.typeId = "minecraft:player";
    this.isValid = true;
    this.location = { x: 0, y: 64, z: 0 };
    this.dimension = {};
  }
}

function createOwned(world, player, id, dimension = "overworld", register = true) {
  const unit = new FakeUnit(id);
  assert.equal(bindUndeadOwner(unit, player).ok, true);
  world.dimensions[dimension].push(unit);
  if (register) assert.equal(registerArmyUnit(world, id, player.id).ok, true);
  return unit;
}

test("roster discovery finds only loaded, registered, same-owner units across dimensions", () => {
  const world = new FakeWorld();
  const owner = new FakePlayer("owner");
  const stranger = new FakePlayer("stranger");
  const local = createOwned(world, owner, "local");
  const nether = createOwned(world, owner, "nether", "nether");
  const foreign = createOwned(world, stranger, "foreign");
  createOwned(world, owner, "unregistered", "the_end", false);

  const result = findLoadedOwnedSkeletonWarriors(world, owner);
  assert.equal(result.ok, true);
  assert.equal(result.registeredCount, 2);
  assert.deepEqual(result.units.map((unit) => unit.id), [local.id, nether.id]);
});

test("group orders update every loaded registered same-owner warrior", () => {
  const world = new FakeWorld();
  const owner = new FakePlayer("owner");
  const stranger = new FakePlayer("stranger");
  const first = createOwned(world, owner, "first");
  const second = createOwned(world, owner, "second", "nether");
  const foreign = createOwned(world, stranger, "foreign");
  const result = commandAllOwnedSkeletonWarriors(world, owner, "guard");
  assert.deepEqual(
    { ok: result.ok, succeeded: result.succeeded, failed: result.failed, total: result.total },
    { ok: true, succeeded: 2, failed: 0, total: 2 },
  );
  assert.equal(readArmyCommand(first).command, "guard");
  assert.equal(readArmyCommand(second).command, "guard");
  assert.equal(readArmyCommand(foreign).command, "follow");
});

test("recall orders all loaded registered warriors to Follow", () => {
  const world = new FakeWorld();
  const owner = new FakePlayer("owner");
  const first = createOwned(world, owner, "first");
  const second = createOwned(world, owner, "second", "the_end");
  const result = recallOwnedSkeletonWarriors(world, owner);
  assert.equal(result.ok, true);
  assert.equal(result.succeeded, 2);
  assert.equal(readArmyCommand(first).command, "follow");
  assert.equal(readArmyCommand(second).command, "follow");
});

test("group orders do not bypass a corrupt registry or accept invalid commands", () => {
  const world = new FakeWorld();
  const owner = new FakePlayer("owner");
  world.properties.set("arcanum:army_registry", "{broken");
  assert.equal(commandAllOwnedSkeletonWarriors(world, owner, "guard").error, "army_registry_json_invalid");
  world.properties.clear();
  assert.equal(commandAllOwnedSkeletonWarriors(world, owner, "teleport").error, "army_command_unknown");
  assert.equal(commandAllOwnedSkeletonWarriors(world, owner, "guard").error, "army_no_loaded_owned_units");
});

test("dismissal removes the entity and unregisters its capacity slot", () => {
  const world = new FakeWorld();
  const owner = new FakePlayer("owner");
  const unit = createOwned(world, owner, "unit");
  const result = dismissOwnedSkeletonWarrior(world, owner, unit);
  assert.equal(result.ok, true);
  assert.equal(unit.isValid, false);
  assert.equal(countOwnedUndead(world, owner.id).count, 0);
});

test("dismissal rejects foreign owners and unregistered units", () => {
  const world = new FakeWorld();
  const owner = new FakePlayer("owner");
  const stranger = new FakePlayer("stranger");
  const unit = createOwned(world, owner, "unit");
  assert.equal(dismissOwnedSkeletonWarrior(world, stranger, unit).error, "army_owner_mismatch");
  const unregistered = createOwned(world, owner, "unregistered", "nether", false);
  assert.equal(dismissOwnedSkeletonWarrior(world, owner, unregistered).error, "army_unit_not_registered");
  assert.equal(unit.isValid, true);
  assert.equal(unregistered.isValid, true);
});

test("failed entity removal restores the registry record", () => {
  const world = new FakeWorld();
  const owner = new FakePlayer("owner");
  const unit = createOwned(world, owner, "unit");
  unit.failRemove = true;
  const result = dismissOwnedSkeletonWarrior(world, owner, unit);
  assert.equal(result.error, "army_dismiss_failed");
  assert.equal(unit.isValid, true);
  assert.equal(countOwnedUndead(world, owner.id).count, 1);
});
