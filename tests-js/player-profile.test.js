import test from "node:test";
import assert from "node:assert/strict";
import {
  createDefaultProfile,
  readProfile,
  transactProfile,
  validateProfile,
} from "../behavior_pack/Arcanum_BP/scripts/core/player-profile.js";
import {
  adjustResource,
  getPlayerProgress,
  promotePlayer,
} from "../behavior_pack/Arcanum_BP/scripts/core/economy.js";

class FakePlayer {
  constructor(initialValue) {
    this.properties = new Map();
    if (initialValue !== undefined) this.properties.set("arcanum:player_profile", initialValue);
    this.failWrites = false;
  }
  getDynamicProperty(key) {
    return this.properties.get(key);
  }
  setDynamicProperty(key, value) {
    if (this.failWrites) throw new Error("simulated storage failure");
    this.properties.set(key, value);
  }
}

test("new player receives a versioned profile with the initial magic reserve", () => {
  const player = new FakePlayer();
  const result = readProfile(player);
  assert.equal(result.ok, true);
  assert.equal(result.created, true);
  assert.deepEqual(result.profile, createDefaultProfile());
  assert.equal(JSON.parse(player.properties.get("arcanum:player_profile")).schemaVersion, 4);
});

test("existing profile loads without being rewritten", () => {
  const profile = createDefaultProfile();
  profile.soulEssence = 27;
  const serialized = JSON.stringify(profile);
  const player = new FakePlayer(serialized);
  const result = readProfile(player);
  assert.equal(result.ok, true);
  assert.equal(result.created, false);
  assert.equal(player.properties.get("arcanum:player_profile"), serialized);
});

test("corrupt JSON is rejected and never overwritten", () => {
  const player = new FakePlayer("{broken");
  const result = readProfile(player);
  assert.deepEqual(result, { ok: false, error: "profile_json_invalid" });
  assert.equal(player.properties.get("arcanum:player_profile"), "{broken");
});

test("unknown schema version is rejected without destructive reset", () => {
  const player = new FakePlayer(JSON.stringify({ ...createDefaultProfile(), schemaVersion: 99 }));
  const before = player.properties.get("arcanum:player_profile");
  assert.equal(readProfile(player).error, "profile_version_unsupported");
  assert.equal(player.properties.get("arcanum:player_profile"), before);
});

test("invalid balances, ranks, and extra fields fail validation", () => {
  assert.equal(validateProfile({ ...createDefaultProfile(), soulEssence: -1 }).ok, false);
  assert.equal(validateProfile({ ...createDefaultProfile(), necroticEnergy: 1.5 }).ok, false);
  assert.equal(validateProfile({ ...createDefaultProfile(), rank: "admin" }).ok, false);
  assert.equal(validateProfile({ ...createDefaultProfile(), isAdmin: true }).ok, false);
  assert.equal(validateProfile({ ...createDefaultProfile(), soulEssenceReceipts: ["x", "x"] }).ok, false);
});

test("resource credits and spends commit valid balances", () => {
  const player = new FakePlayer();
  assert.equal(adjustResource(player, "soul_essence", 40, "credit").ok, true);
  assert.equal(adjustResource(player, "soul_essence", 12, "spend").ok, true);
  assert.equal(getPlayerProgress(player).progress.soulEssence, 28);
});

test("insufficient funds and invalid operations do not mutate saved state", () => {
  const emptyProfile = { ...createDefaultProfile(), necroticEnergy: 0 };
  const player = new FakePlayer(JSON.stringify(emptyProfile));
  const before = readProfile(player).profile;
  assert.equal(adjustResource(player, "necrotic_energy", 1, "spend").error, "insufficient_resource");
  assert.equal(adjustResource(player, "necrotic_energy", 1, "grant").error, "operation_invalid");
  assert.deepEqual(readProfile(player).profile, before);
});

test("invalid resource inputs are rejected", () => {
  const player = new FakePlayer();
  assert.equal(adjustResource(player, "gold", 1, "credit").error, "resource_unknown");
  assert.equal(adjustResource(player, "soul_essence", 0, "credit").error, "amount_invalid");
  assert.equal(adjustResource(player, "soul_essence", 1.2, "credit").error, "amount_invalid");
});

test("resource overflow is rejected without changing the balance", () => {
  const player = new FakePlayer(JSON.stringify({
    ...createDefaultProfile(),
    soulEssence: Number.MAX_SAFE_INTEGER,
  }));
  const before = player.properties.get("arcanum:player_profile");
  assert.equal(adjustResource(player, "soul_essence", 1, "credit").error, "resource_overflow");
  assert.equal(player.properties.get("arcanum:player_profile"), before);
});

test("rank promotion requires the next rank and its progression milestones", () => {
  const player = new FakePlayer();
  assert.equal(promotePlayer(player, "deathweaver").error, "rank_transition_invalid");
  assert.equal(promotePlayer(player, "gravecaller").error, "rank_requirements_unmet");
  const profile = createDefaultProfile();
  profile.stats.soulEssenceEarned = 3;
  profile.stats.skeletonWarriorsRaised = 1;
  profile.schoolMastery.necromancy = 100;
  player.properties.set("arcanum:player_profile", JSON.stringify(profile));
  assert.equal(promotePlayer(player, "gravecaller").ok, true);
  assert.equal(getPlayerProgress(player).progress.rank, "gravecaller");
});

test("storage failure leaves the previous profile intact", () => {
  const player = new FakePlayer();
  readProfile(player);
  const before = player.properties.get("arcanum:player_profile");
  player.failWrites = true;
  assert.equal(transactProfile(player, (draft) => { draft.soulEssence = 5; }).error, "profile_write_failed");
  assert.equal(player.properties.get("arcanum:player_profile"), before);
});
