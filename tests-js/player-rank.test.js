import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultProfile, readProfile, transactProfile } from "../behavior_pack/Arcanum_BP/scripts/core/player-profile.js";
import { getPlayerRankProgress, promotePlayerByMerit, PLAYER_RANK_REQUIREMENTS } from "../behavior_pack/Arcanum_BP/scripts/core/player-rank.js";

class FakePlayer {
  constructor() { this.properties = new Map(); this.messages = []; this.failWrites = false; }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) {
    if (this.failWrites) throw new Error("simulated write failure");
    this.properties.set(key, value);
  }
  sendMessage(message) { this.messages.push(message); }
}

function qualify(player, rank) {
  const req = PLAYER_RANK_REQUIREMENTS[rank];
  return transactProfile(player, (draft) => {
    draft.stats.soulEssenceEarned = req.soulEssenceEarned;
    draft.schoolMastery.soulcraft = req.schoolThreshold;
    for (let i = 1; i < req.minimumSchools; i += 1) {
      draft.schoolMastery[["necromancy", "death_magic", "blood_magic", "curses", "dominion"][i - 1]] = req.schoolThreshold;
    }
    const currentTotal = Object.values(draft.schoolMastery).reduce((a, b) => a + b, 0);
    if (currentTotal < req.totalMastery) {
      draft.schoolMastery.soulcraft += req.totalMastery - currentTotal;
    }
    if (req.warriorsRaised) draft.stats.skeletonWarriorsRaised = req.warriorsRaised;
    if (req.soulDrainsCast) draft.stats.soulDrainsCast = req.soulDrainsCast;
    if (req.championPathsChosen) draft.stats.championPathsChosen = req.championPathsChosen;
  });
}

test("initial rank exposes the next-rank requirements without auto-promoting", () => {
  const player = new FakePlayer();
  const result = getPlayerRankProgress(player);
  assert.equal(result.ok, true);
  assert.equal(result.rank, "initiate");
  assert.equal(result.nextRank, "gravecaller");
  assert.equal(result.eligible, false);
  assert.ok(result.missing.length >= 4);
  assert.equal(readProfile(player).profile.rank, "initiate");
});

test("all five promotions require their complete rank-specific milestones", () => {
  const player = new FakePlayer();
  const ranks = ["initiate", "gravecaller", "necromancer", "deathweaver", "lich_lord"];
  for (const rank of ranks) {
    qualify(player, rank);
    const progress = getPlayerRankProgress(player);
    assert.equal(progress.ok, true);
    assert.equal(progress.eligible, true, rank + " should qualify");
    const promoted = promotePlayerByMerit(player);
    assert.equal(promoted.ok, true, rank + " should promote");
    assert.equal(promoted.previousRank, rank);
    assert.equal(readProfile(player).profile.rank, PLAYER_RANK_REQUIREMENTS[rank].next);
  }
  assert.equal(getPlayerRankProgress(player).maxRank, true);
});

test("promotion cannot skip ranks or occur before requirements are met", () => {
  const player = new FakePlayer();
  assert.equal(promotePlayerByMerit(player).error, "rank_requirements_unmet");
  assert.equal(readProfile(player).profile.rank, "initiate");
  qualify(player, "initiate");
  assert.equal(promotePlayerByMerit(player).rank, "gravecaller");
  assert.equal(promotePlayerByMerit(player).error, "rank_requirements_unmet");
  assert.equal(readProfile(player).profile.rank, "gravecaller");
});

test("maximum rank cannot be promoted further", () => {
  const player = new FakePlayer();
  transactProfile(player, (draft) => { draft.rank = "death_sovereign"; });
  const progress = getPlayerRankProgress(player);
  assert.equal(progress.maxRank, true);
  assert.equal(promotePlayerByMerit(player).error, "rank_maximum_reached");
});

test("rank promotion preserves resources, mastery and lifetime milestones", () => {
  const player = new FakePlayer();
  qualify(player, "initiate");
  const before = readProfile(player).profile;
  const result = promotePlayerByMerit(player);
  const after = readProfile(player).profile;
  assert.equal(result.ok, true);
  assert.equal(after.soulEssence, before.soulEssence);
  assert.equal(after.necroticEnergy, before.necroticEnergy);
  assert.deepEqual(after.schoolMastery, before.schoolMastery);
  assert.deepEqual(after.stats, before.stats);
});

test("failed persistence never advances rank or reports promotion", () => {
  const player = new FakePlayer();
  qualify(player, "initiate");
  const before = player.properties.get("arcanum:player_profile");
  player.failWrites = true;
  assert.equal(promotePlayerByMerit(player).error, "profile_write_failed");
  assert.equal(player.properties.get("arcanum:player_profile"), before);
  assert.deepEqual(player.messages, []);
});
