import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_MEMORIAL_RECORDS,
  createEmptyArmyMemorial,
  listArmyMemorialRecords,
  readArmyMemorial,
  recordArmyDeath,
  removeArmyMemorialRecord,
  setArmyResurrectionEntity,
  validateArmyMemorial,
} from "../behavior_pack/Arcanum_BP/scripts/core/army-memorial.js";
import { createInitialUndeadProgression } from "../behavior_pack/Arcanum_BP/scripts/core/undead-progression.js";

class FakeWorld {
  constructor() { this.properties = new Map(); this.time = 1000; this.failWrites = false; }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) {
    if (this.failWrites) throw new Error("simulated memorial write failure");
    this.properties.set(key, value);
  }
  getAbsoluteTime() { return this.time; }
}
function deadEntity(id, ownerId = "owner-1") {
  return {
    id,
    nameTag: "Fallen Vanguard",
    location: { x: 12.8, y: 64.2, z: -4.1 },
    dimension: { id: "overworld" },
    isValid: true,
    getDynamicProperty: (key) => key === "arcanum:owner_id" ? ownerId : undefined,
  };
}

test("empty memorial is versioned and initialized without a write", () => {
  const world = new FakeWorld();
  assert.deepEqual(readArmyMemorial(world), { ok: true, memorial: createEmptyArmyMemorial(), created: true });
  assert.equal(world.properties.size, 0);
});

test("death records preserve individual progression and are filtered by owner", () => {
  const world = new FakeWorld();
  const progression = {
    ...createInitialUndeadProgression(),
    rank: "legendary",
    battleMerit: 1000,
    evolutionPath: "grave_reaver",
    pendingNotifications: ["advanced", "elite", "champion", "legendary"],
  };
  const result = recordArmyDeath(world, deadEntity("dead-1"), "owner-1", progression);
  assert.equal(result.ok, true);
  assert.equal(result.recorded, true);
  assert.deepEqual(result.record.deathLocation, { x: 12, y: 64, z: -5 });
  assert.equal(result.record.name, "Fallen Vanguard");
  assert.equal(result.record.rank, "legendary");
  assert.equal(result.record.evolutionPath, "grave_reaver");
  assert.equal(result.record.deathTick, 1000);
  assert.equal(listArmyMemorialRecords(world, "owner-1").records.length, 1);
  assert.equal(listArmyMemorialRecords(world, "owner-2").records.length, 0);
});

test("duplicate death callbacks cannot create duplicate memorial records", () => {
  const world = new FakeWorld();
  const progression = createInitialUndeadProgression();
  assert.equal(recordArmyDeath(world, deadEntity("dead-2"), "owner-1", progression).recorded, true);
  const duplicate = recordArmyDeath(world, deadEntity("dead-2"), "owner-1", progression);
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.duplicate, true);
  assert.equal(listArmyMemorialRecords(world, "owner-1").records.length, 1);
});

test("memorial validates progression, ownership, size, and duplicate IDs", () => {
  const record = recordArmyDeath(new FakeWorld(), deadEntity("dead-3"), "owner-1", createInitialUndeadProgression()).record;
  const base = { schemaVersion: 1, records: [record] };
  assert.deepEqual(validateArmyMemorial(base), { ok: true });
  assert.equal(validateArmyMemorial({ ...base, records: [record, record] }).error, "army_memorial_duplicate_record");
  assert.equal(validateArmyMemorial({ ...base, extra: true }).error, "army_memorial_shape_invalid");
  assert.equal(validateArmyMemorial({ ...base, records: [{ ...record, battleMerit: 900, rank: "advanced" }] }).error,
    "army_memorial_progression_invalid");
});

test("resurrection reservation is owner-scoped and can be removed after commit", () => {
  const world = new FakeWorld();
  const record = recordArmyDeath(world, deadEntity("dead-4"), "owner-1", createInitialUndeadProgression()).record;
  assert.equal(setArmyResurrectionEntity(world, "owner-2", record.recordId, "new-unit").error,
    "army_memorial_record_not_found");
  assert.equal(setArmyResurrectionEntity(world, "owner-1", record.recordId, "new-unit").ok, true);
  assert.equal(listArmyMemorialRecords(world, "owner-1").records[0].resurrectionEntityId, "new-unit");
  assert.deepEqual(removeArmyMemorialRecord(world, "owner-1", record.recordId), { ok: true, removed: true });
  assert.equal(listArmyMemorialRecords(world, "owner-1").records.length, 0);
});

test("memorial is bounded to the latest 64 records", () => {
  const world = new FakeWorld();
  for (let i = 0; i < MAX_MEMORIAL_RECORDS + 1; i += 1) {
    world.time = i + 1;
    assert.equal(recordArmyDeath(world, deadEntity("dead-" + i), "owner-1", createInitialUndeadProgression()).ok, true);
  }
  const records = listArmyMemorialRecords(world, "owner-1").records;
  assert.equal(records.length, MAX_MEMORIAL_RECORDS);
  assert.equal(records.some((record) => record.recordId === "dead-0"), false);
  assert.equal(records[0].recordId, "dead-64");
});

test("corrupt memorial storage fails closed and is never overwritten", () => {
  const world = new FakeWorld();
  world.properties.set("arcanum:army_memorial", "{broken");
  assert.equal(readArmyMemorial(world).error, "army_memorial_json_invalid");
  assert.equal(recordArmyDeath(world, deadEntity("dead-corrupt"), "owner-1", createInitialUndeadProgression()).error,
    "army_memorial_json_invalid");
  assert.equal(world.properties.get("arcanum:army_memorial"), "{broken");
});

test("write failure does not claim that a death record was saved", () => {
  const world = new FakeWorld();
  world.failWrites = true;
  assert.equal(recordArmyDeath(world, deadEntity("dead-write-fail"), "owner-1", createInitialUndeadProgression()).error,
    "army_memorial_write_failed");
});
