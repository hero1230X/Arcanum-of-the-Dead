import test from "node:test";
import assert from "node:assert/strict";
import {
  createDefaultSpellLoadout,
  readSpellLoadout,
  writeSpellLoadout,
  validateSpellLoadout,
  setSpellLoadoutSlot,
  isSpellEquipped,
  EQUIPPABLE_SPELLS,
} from "../behavior_pack/Arcanum_BP/scripts/core/spell-loadout.js";

const PROPERTY = "arcanum:spell_loadout";

class FakePlayer {
  constructor(value) { this.properties = new Map(); if (value !== undefined) this.properties.set(PROPERTY, value); this.failWrites = false; this.failReads = false; }
  getDynamicProperty(key) { if (this.failReads) throw new Error("read failed"); return this.properties.get(key); }
  setDynamicProperty(key, value) { if (this.failWrites) throw new Error("write failed"); this.properties.set(key, value); }
}

test("new players receive a default loadout with Soul Drain equipped and two open slots", () => {
  const player = new FakePlayer();
  const result = readSpellLoadout(player);
  assert.equal(result.ok, true);
  assert.equal(result.created, true);
  assert.deepEqual(result.loadout, createDefaultSpellLoadout());
  assert.deepEqual(result.loadout.slots, ["soul_drain", null, null]);
  assert.equal(player.properties.has(PROPERTY), false);
});

test("all supported spell identities are explicit and unique", () => {
  assert.deepEqual(Object.keys(EQUIPPABLE_SPELLS).sort(),
    ["legion_rally", "sanguine_bolt", "soul_drain", "soul_mend", "withering_hex"]);
  assert.equal(validateSpellLoadout(createDefaultSpellLoadout()).ok, true);
});

test("slot assignment persists and equipped checks read the committed loadout", () => {
  const player = new FakePlayer();
  const result = setSpellLoadoutSlot(player, 1, "soul_mend");
  assert.equal(result.ok, true);
  assert.equal(isSpellEquipped(player, "soul_mend").equipped, true);
  assert.equal(isSpellEquipped(player, "sanguine_bolt").equipped, false);
  assert.deepEqual(readSpellLoadout(player).loadout.slots, ["soul_drain", "soul_mend", null]);
});

test("a spell cannot occupy more than one slot", () => {
  const player = new FakePlayer();
  assert.equal(setSpellLoadoutSlot(player, 1, "soul_drain").error, "spell_already_equipped");
  assert.deepEqual(readSpellLoadout(player).loadout.slots, ["soul_drain", null, null]);
});

test("replacing and clearing a slot never changes other slots", () => {
  const player = new FakePlayer();
  assert.equal(setSpellLoadoutSlot(player, 1, "soul_mend").ok, true);
  assert.equal(setSpellLoadoutSlot(player, 2, "withering_hex").ok, true);
  assert.equal(setSpellLoadoutSlot(player, 1, "sanguine_bolt").ok, true);
  assert.equal(setSpellLoadoutSlot(player, 2, null).ok, true);
  assert.deepEqual(readSpellLoadout(player).loadout.slots, ["soul_drain", "sanguine_bolt", null]);
});

test("invalid slots and unknown spell IDs are rejected without writes", () => {
  const player = new FakePlayer();
  assert.equal(setSpellLoadoutSlot(player, -1, "soul_mend").error, "spell_slot_invalid");
  assert.equal(setSpellLoadoutSlot(player, 3, "soul_mend").error, "spell_slot_invalid");
  assert.equal(setSpellLoadoutSlot(player, 1, "gravebound_spell").error, "spell_unknown");
  assert.equal(player.properties.has(PROPERTY), false);
});

test("malformed, duplicate and unsupported saved loadouts fail closed without overwrite", () => {
  for (const stored of [
    "{broken",
    JSON.stringify({ schemaVersion: 2, slots: ["soul_drain", null, null] }),
    JSON.stringify({ schemaVersion: 1, slots: ["soul_drain", "soul_drain", null] }),
    JSON.stringify({ schemaVersion: 1, slots: ["gravebound_spell", null, null] }),
    JSON.stringify({ schemaVersion: 1, slots: ["soul_drain", null] }),
  ]) {
    const player = new FakePlayer(stored);
    const result = readSpellLoadout(player);
    assert.equal(result.ok, false);
    assert.equal(player.properties.get(PROPERTY), stored);
  }
});

test("failed reads and writes never claim a loadout was changed", () => {
  const player = new FakePlayer();
  player.failReads = true;
  assert.equal(readSpellLoadout(player).error, "spell_loadout_read_failed");
  player.failReads = false;
  player.failWrites = true;
  assert.equal(writeSpellLoadout(player, createDefaultSpellLoadout()).error, "spell_loadout_write_failed");
  assert.equal(setSpellLoadoutSlot(player, 1, "soul_mend").error, "spell_loadout_write_failed");
  assert.equal(player.properties.has(PROPERTY), false);
});

test("unknown spell checks and corrupt loadouts fail closed", () => {
  const player = new FakePlayer();
  assert.equal(isSpellEquipped(player, "unknown").error, "spell_unknown");
  player.properties.set(PROPERTY, "{broken");
  assert.equal(isSpellEquipped(player, "soul_drain").error, "spell_loadout_json_invalid");
});
