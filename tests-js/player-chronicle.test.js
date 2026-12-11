import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultProfile, readProfile, validateProfile } from "../behavior_pack/Arcanum_BP/scripts/core/player-profile.js";
import { creditSoulEssenceReward, getPlayerChronicle, PLAYER_CHRONICLE_MAX_EVENTS, recordPlayerEvent } from "../behavior_pack/Arcanum_BP/scripts/core/player-chronicle.js";

class FakePlayer {
  constructor(value) { this.properties = new Map(); if (value !== undefined) this.properties.set("arcanum:player_profile", value); this.failWrites = false; this.messages = []; }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) { if (this.failWrites) throw new Error("simulated storage failure"); this.properties.set(key, value); }
  sendMessage(message) { this.messages.push(message); }
}
function v1Profile(overrides = {}) { return { schemaVersion: 1, soulEssence: 17, necroticEnergy: 42, rank: "gravecaller", ...overrides }; }

test("valid v1 profile migrates once and preserves balances and rank", () => {
  const player = new FakePlayer(JSON.stringify(v1Profile()));
  const result = readProfile(player);
  assert.equal(result.ok, true); assert.equal(result.migrated, true);
  assert.equal(result.profile.schemaVersion, 4); assert.equal(result.profile.soulEssence, 17);
  assert.equal(result.profile.necroticEnergy, 42); assert.equal(result.profile.rank, "gravecaller");
  assert.deepEqual(result.profile.stats, createDefaultProfile().stats);
  assert.deepEqual(result.profile.achievements, []); assert.deepEqual(result.profile.chronicle, []);\n  assert.deepEqual(result.profile.soulEssenceReceipts, []);
  assert.equal(readProfile(player).migrated, false);
});

test("valid v2 profiles migrate once and initialize all six school masteries", () => {
  const player = new FakePlayer(JSON.stringify({
    schemaVersion: 2, soulEssence: 9, necroticEnergy: 31, rank: "necromancer",
    stats: createDefaultProfile().stats, achievements: ["first_soul_drain"],
    chronicle: ["soul_drain_cast"],
  }));
  const result = readProfile(player);
  assert.equal(result.ok, true); assert.equal(result.migrated, true);
  assert.equal(result.profile.schemaVersion, 4);
  assert.equal(result.profile.soulEssence, 9);
  assert.equal(result.profile.necroticEnergy, 31);
  assert.equal(result.profile.rank, "necromancer");
  assert.deepEqual(result.profile.schoolMastery, createDefaultProfile().schoolMastery);
  assert.equal(readProfile(player).migrated, false);
});

test("valid v3 profiles migrate to v4 with an empty idempotency receipt ledger", () => {
  const v3 = createDefaultProfile();
  v3.schemaVersion = 3;
  delete v3.soulEssenceReceipts;
  v3.soulEssence = 14;
  const player = new FakePlayer(JSON.stringify(v3));
  const result = readProfile(player);
  assert.equal(result.ok, true);
  assert.equal(result.migrated, true);
  assert.equal(result.profile.schemaVersion, 4);
  assert.equal(result.profile.soulEssence, 14);
  assert.deepEqual(result.profile.soulEssenceReceipts, []);
});

test("malformed v1 and unknown versions fail closed without overwrite", () => {
  const malformed = new FakePlayer(JSON.stringify(v1Profile({ soulEssence: -1 })));
  const before = malformed.properties.get("arcanum:player_profile");
  assert.equal(readProfile(malformed).error, "profile_resource_invalid");
  assert.equal(malformed.properties.get("arcanum:player_profile"), before);
  const unknown = new FakePlayer(JSON.stringify({ ...createDefaultProfile(), schemaVersion: 99 }));
  const unknownBefore = unknown.properties.get("arcanum:player_profile");
  assert.equal(readProfile(unknown).error, "profile_version_unsupported");
  assert.equal(unknown.properties.get("arcanum:player_profile"), unknownBefore);
});

test("invalid stats, duplicate achievements and unknown events fail validation", () => {
  const base = createDefaultProfile();
  assert.equal(validateProfile({ ...base, stats: { ...base.stats, soulDrainsCast: -1 } }).ok, false);
  assert.equal(validateProfile({ ...base, achievements: ["first_soul_drain", "first_soul_drain"] }).ok, false);
  assert.equal(validateProfile({ ...base, chronicle: ["unknown"] }).ok, false);
});

test("Soul Essence reward updates balance, lifetime statistic, Chronicle and achievement atomically", () => {
  const player = new FakePlayer(); const result = creditSoulEssenceReward(player, "reward-1");
  assert.equal(result.ok, true); assert.equal(result.profile.soulEssence, 1);
  assert.equal(result.profile.stats.soulEssenceEarned, 1);
  assert.deepEqual(result.unlockedAchievements, ["essence_awakening"]);
  assert.equal(result.profile.chronicle.at(-1), "soul_essence_earned");
  assert.deepEqual(player.messages, ["§6Achievement unlocked: §fFirst Echo§6."]);
});

test("Soul Essence reward receipts make repeated credits idempotent", () => {
  const player = new FakePlayer();
  const first = creditSoulEssenceReward(player, "entity-123");
  const duplicate = creditSoulEssenceReward(player, "entity-123");
  assert.equal(first.ok, true);
  assert.equal(duplicate.ok, true);
  assert.equal(duplicate.duplicate, true);
  assert.equal(readProfile(player).profile.soulEssence, 1);
  assert.deepEqual(readProfile(player).profile.soulEssenceReceipts, ["entity-123"]);
});

test("successful action events unlock achievements once and update lifetime counters", () => {
  const player = new FakePlayer();
  assert.deepEqual(recordPlayerEvent(player, "soul_drain_cast").unlockedAchievements, ["first_soul_drain"]);
  assert.deepEqual(recordPlayerEvent(player, "soul_drain_cast").unlockedAchievements, []);
  for (let i = 0; i < 24; i++) recordPlayerEvent(player, "soul_drain_cast");
  const current = getPlayerChronicle(player);
  assert.equal(current.summary.stats.soulDrainsCast, 26);
  assert.equal(current.summary.unlockedAchievementCount, 2);
  assert.equal(current.achievements.find((item) => item.id === "adept_drainer").unlocked, true);
});

test("Chronicle retains only the latest 32 entries while lifetime counters persist", () => {
  const player = new FakePlayer();
  for (let i = 0; i < PLAYER_CHRONICLE_MAX_EVENTS + 5; i++) recordPlayerEvent(player, "skeleton_warrior_raised");
  const current = readProfile(player).profile;
  assert.equal(current.chronicle.length, PLAYER_CHRONICLE_MAX_EVENTS);
  assert.equal(current.stats.skeletonWarriorsRaised, PLAYER_CHRONICLE_MAX_EVENTS + 5);
  assert.equal(current.achievements.includes("triumvirate"), true);
});

test("unknown events and failed persistence do not mutate player data", () => {
  const player = new FakePlayer(); const before = player.properties.get("arcanum:player_profile");
  assert.equal(recordPlayerEvent(player, "fake_event").error, "player_event_unknown");
  assert.equal(player.properties.get("arcanum:player_profile"), before);
  player.failWrites = true;
  assert.equal(creditSoulEssenceReward(player, "reward-failed").error, "profile_write_failed");
});
