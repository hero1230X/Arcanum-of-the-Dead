import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultProfile, readProfile } from "../behavior_pack/Arcanum_BP/scripts/core/player-profile.js";
import {
  DEFAULT_PLAYER_TITLE,
  PLAYER_TITLES,
  getPlayerTitles,
  getActivePlayerTitle,
  setActivePlayerTitle,
} from "../behavior_pack/Arcanum_BP/scripts/core/player-titles.js";

const PROPERTY = "arcanum:active_title";

class FakePlayer {
  constructor(profile = createDefaultProfile()) {
    this.properties = new Map([["arcanum:player_profile", JSON.stringify(profile)]]);
    this.failTitleReads = false;
    this.failWrites = false;
  }
  getDynamicProperty(key) { if (key === PROPERTY && this.failTitleReads) throw new Error("read failed"); return this.properties.get(key); }
  setDynamicProperty(key, value) { if (this.failWrites) throw new Error("write failed"); this.properties.set(key, value); }
}

test("new players receive the default Initiate of the Veil title without a profile migration", () => {
  const player = new FakePlayer();
  const active = getActivePlayerTitle(player);
  assert.equal(active.ok, true);
  assert.equal(active.activeId, DEFAULT_PLAYER_TITLE);
  assert.equal(active.title.name, "Initiate of the Veil");
  assert.equal(player.properties.has(PROPERTY), false);
  assert.equal(readProfile(player).profile.schemaVersion, 4);
});

test("title unlocks derive from permanent achievements and player rank", () => {
  const profile = createDefaultProfile();
  profile.achievements = ["fifty_souls", "adept_drainer", "triumvirate", "champion_path"];
  profile.rank = "deathweaver";
  const player = new FakePlayer(profile);
  const result = getPlayerTitles(player);
  assert.equal(result.ok, true);
  const unlocked = result.titles.filter((title) => title.unlocked).map((title) => title.id);
  assert.deepEqual(unlocked, [
    "veil_initiate", "soulkeeper", "siphon_adept", "grave_commander", "oathkeeper", "deathweaver",
  ]);
});

test("players can select only an unlocked title and selection persists", () => {
  const profile = createDefaultProfile();
  profile.achievements = ["fifty_souls"];
  const player = new FakePlayer(profile);
  const changed = setActivePlayerTitle(player, "soulkeeper");
  assert.equal(changed.ok, true);
  assert.equal(changed.title.name, "Soulkeeper");
  assert.equal(getActivePlayerTitle(player).activeId, "soulkeeper");
  assert.equal(setActivePlayerTitle(player, "lich_lord").error, "player_title_not_unlocked");
});

test("unknown titles and corrupt active title values fail closed", () => {
  const player = new FakePlayer();
  assert.equal(setActivePlayerTitle(player, "gravebound").error, "player_title_unknown");
  player.properties.set(PROPERTY, 42);
  assert.equal(getActivePlayerTitle(player).error, "player_title_value_invalid");
  player.properties.set(PROPERTY, "lich_lord");
  assert.equal(getActivePlayerTitle(player).error, "player_title_not_unlocked");
});

test("failed reads and writes never claim a title changed", () => {
  const player = new FakePlayer();
  player.failTitleReads = true;
  assert.equal(getActivePlayerTitle(player).error, "player_title_read_failed");
  player.failTitleReads = false;
  player.failWrites = true;
  assert.equal(setActivePlayerTitle(player, DEFAULT_PLAYER_TITLE).error, "player_title_write_failed");
  assert.equal(player.properties.has(PROPERTY), false);
});

test("title catalogue identifiers remain unique and bounded", () => {
  assert.equal(PLAYER_TITLES.length, 8);
  assert.equal(new Set(PLAYER_TITLES.map((title) => title.id)).size, PLAYER_TITLES.length);
});
