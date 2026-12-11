import test from "node:test";
import assert from "node:assert/strict";
import {
  createDefaultProfile,
  PLAYER_PROFILE_SCHOOL_IDS,
  readProfile,
} from "../behavior_pack/Arcanum_BP/scripts/core/player-profile.js";
import {
  getSchoolMasteries,
  recordSchoolMastery,
  SCHOOL_MASTERY_MAX,
  SCHOOL_MASTERY_REWARD_PER_ACTION,
} from "../behavior_pack/Arcanum_BP/scripts/core/school-mastery.js";

class FakePlayer {
  constructor() { this.properties = new Map(); this.messages = []; this.failWrites = false; }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) {
    if (this.failWrites) throw new Error("simulated storage failure");
    this.properties.set(key, value);
  }
  sendMessage(message) { this.messages.push(message); }
}

test("new profiles include exactly six independent zeroed school mastery tracks", () => {
  const player = new FakePlayer();
  const loaded = readProfile(player);
  assert.equal(loaded.ok, true);
  assert.deepEqual(Object.keys(loaded.profile.schoolMastery).sort(), [...PLAYER_PROFILE_SCHOOL_IDS].sort());
  assert.deepEqual(loaded.profile.schoolMastery, createDefaultProfile().schoolMastery);
});

test("each school records mastery only in its own track", () => {
  const player = new FakePlayer();
  for (const school of PLAYER_PROFILE_SCHOOL_IDS) {
    const result = recordSchoolMastery(player, school);
    assert.equal(result.ok, true);
    assert.equal(result.points, SCHOOL_MASTERY_REWARD_PER_ACTION);
  }
  const loaded = readProfile(player);
  for (const school of PLAYER_PROFILE_SCHOOL_IDS) assert.equal(loaded.profile.schoolMastery[school], 5);
});

test("mastery tiers advance at 100, 300, 600, and 1000 points", () => {
  const player = new FakePlayer();
  const thresholds = [100, 200, 300, 300, 400];
  const expected = ["Adept", "Expert", "Master", "Grandmaster"];
  const results = [];
  for (const amount of thresholds) {
    const result = recordSchoolMastery(player, "soulcraft", amount);
    if (result.unlockedTier) results.push(result.unlockedTier);
  }
  assert.deepEqual(results, expected);
  assert.equal(readProfile(player).profile.schoolMastery.soulcraft, 1000);
  assert.equal(player.messages.length, 4);
});

test("mastery caps safely and never accepts an unknown school or invalid reward", () => {
  const player = new FakePlayer();
  assert.equal(recordSchoolMastery(player, "gravebound").error, "school_unknown");
  assert.equal(recordSchoolMastery(player, "soulcraft", 0).error, "mastery_amount_invalid");
  assert.equal(recordSchoolMastery(player, "soulcraft", 51).error, "mastery_amount_invalid");
  recordSchoolMastery(player, "soulcraft", SCHOOL_MASTERY_MAX);
  const result = recordSchoolMastery(player, "soulcraft");
  assert.equal(result.ok, true);
  assert.equal(result.points, SCHOOL_MASTERY_MAX);
  assert.equal(result.gained, 0);
  assert.equal(result.tier, "Grandmaster");
});

test("school mastery summaries expose tier and progress to the next threshold", () => {
  const player = new FakePlayer();
  recordSchoolMastery(player, "curses", 95);
  const result = getSchoolMasteries(player);
  const curses = result.schools.find((school) => school.id === "curses");
  assert.equal(curses.points, 95);
  assert.equal(curses.tier, "Novice");
  assert.equal(curses.pointsToNext, 5);
});

test("failed profile writes never claim mastery was awarded", () => {
  const player = new FakePlayer();
  player.failWrites = true;
  assert.equal(recordSchoolMastery(player, "dominion").error, "profile_write_failed");
  assert.equal(player.messages.length, 0);
});
