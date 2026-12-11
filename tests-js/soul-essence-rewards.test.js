import test from "node:test";
import assert from "node:assert/strict";
import {
  SOUL_ESSENCE_CLAIMED_PROPERTY,
  SOUL_ESSENCE_DAILY_CAP,
  SOUL_ESSENCE_DAILY_LIMIT_PROPERTY,
  SOUL_ESSENCE_ELIGIBILITY_PROPERTY,
  SOUL_ESSENCE_PENDING_PROPERTY,
  recoverPendingSoulEssenceRewards,
  awardSoulEssenceForHostileDeath,
  clearSoulEssenceCombatContributions,
  markNaturallySpawnedHostile,
  recordPlayerCombatContribution,
} from "../behavior_pack/Arcanum_BP/scripts/core/soul-essence-rewards.js";
import { createDefaultProfile, readProfile } from "../behavior_pack/Arcanum_BP/scripts/core/player-profile.js";

class FakePlayer {
  constructor(id) {
    this.id = id;
    this.typeId = "minecraft:player";
    this.isValid = true;
    this.properties = new Map([["arcanum:player_profile", JSON.stringify(createDefaultProfile())]]);
    this.messages = [];
    this.failProfileWrites = false;
  }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) {
    if (key === "arcanum:player_profile" && this.failProfileWrites) throw new Error("simulated profile failure");
    this.properties.set(key, value);
  }
  sendMessage(message) { this.messages.push(message); }
}
class FakeEntity {
  constructor(id, typeId = "minecraft:zombie", families = ["monster"]) {
    this.id = id;
    this.typeId = typeId;
    this.isValid = true;
    this.families = new Set(families);
    this.properties = new Map();
  }
  matches(query) { return query.families.some((family) => this.families.has(family)); }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) { this.properties.set(key, value); }
}
class FakeWorld {
  constructor(players = []) {
    this.players = players;
    this.time = 24000;
  }
  getAllPlayers() { return this.players; }
  getAbsoluteTime() { return this.time; }
}
function eligible(target) {
  assert.deepEqual(markNaturallySpawnedHostile(target, "Spawned"), { ok: true, eligible: true });
  return target;
}

test("only naturally spawned hostile monsters are marked eligible", () => {
  const natural = new FakeEntity("natural");
  const eggSpawned = new FakeEntity("egg");
  const born = new FakeEntity("born");
  const passive = new FakeEntity("cow", "minecraft:cow", ["animal"]);
  const undead = new FakeEntity("arcanum-undead", "arcanum:skeleton_warrior", ["monster", "arcanum_undead"]);
  assert.equal(markNaturallySpawnedHostile(natural, "Spawned").eligible, true);
  assert.equal(eggSpawned.getDynamicProperty(SOUL_ESSENCE_ELIGIBILITY_PROPERTY), undefined);
  assert.equal(markNaturallySpawnedHostile(eggSpawned, "Event").eligible, false);
  assert.equal(markNaturallySpawnedHostile(born, "Born").eligible, false);
  assert.equal(markNaturallySpawnedHostile(passive, "Spawned").eligible, false);
  assert.equal(markNaturallySpawnedHostile(undead, "Spawned").eligible, false);
});

test("top direct player contributor earns one essence on an eligible hostile death", () => {
  clearSoulEssenceCombatContributions();
  const player = new FakePlayer("player-1");
  const other = new FakePlayer("player-2");
  const world = new FakeWorld([player, other]);
  const target = eligible(new FakeEntity("mob-1"));
  recordPlayerCombatContribution(target, player, 8);
  recordPlayerCombatContribution(target, other, 4);
  const result = awardSoulEssenceForHostileDeath(world, target);
  assert.deepEqual({ ok: result.ok, awarded: result.awarded, playerId: result.playerId },
    { ok: true, awarded: 1, playerId: "player-1" });
  assert.equal(readProfile(player).profile.soulEssence, 1);
  assert.equal(readProfile(player).profile.stats.soulEssenceEarned, 1);
  assert.equal(readProfile(player).profile.chronicle.at(-1), "soul_essence_earned");
  assert.equal(readProfile(other).profile.soulEssence, 0);
  assert.equal(target.getDynamicProperty(SOUL_ESSENCE_CLAIMED_PROPERTY), true);
  assert.equal(player.messages.length, 2);
  assert.equal(player.messages.some((message) => message.includes("First Echo")), true);
});

test("failed profile credit is queued and recovered exactly once on the next join", () => {
  clearSoulEssenceCombatContributions();
  const player = new FakePlayer("player-recovery");
  player.failProfileWrites = true;
  const world = new FakeWorld([player]);
  const target = eligible(new FakeEntity("mob-recovery"));
  recordPlayerCombatContribution(target, player, 7);
  const failed = awardSoulEssenceForHostileDeath(world, target);
  assert.equal(failed.ok, false);
  assert.equal(failed.error, "soul_essence_credit_pending_recovery");
  assert.deepEqual(JSON.parse(player.getDynamicProperty(SOUL_ESSENCE_PENDING_PROPERTY)), ["mob-recovery"]);
  assert.equal(player.getDynamicProperty(SOUL_ESSENCE_CLAIMED_PROPERTY), undefined);
  assert.equal(readProfile(player).profile.soulEssence, 0);

  player.failProfileWrites = false;
  const recovered = recoverPendingSoulEssenceRewards(player);
  assert.deepEqual(recovered, { ok: true, recovered: 1 });
  assert.equal(readProfile(player).profile.soulEssence, 1);
  assert.deepEqual(readProfile(player).profile.soulEssenceReceipts, ["mob-recovery"]);
  assert.deepEqual(JSON.parse(player.getDynamicProperty(SOUL_ESSENCE_PENDING_PROPERTY)), []);
  assert.deepEqual(recoverPendingSoulEssenceRewards(player), { ok: true, recovered: 0 });
  assert.equal(readProfile(player).profile.soulEssence, 1);
});

test("a committed receipt prevents duplicate credit if pending cleanup is retried", () => {
  clearSoulEssenceCombatContributions();
  const player = new FakePlayer("player-cleanup");
  const world = new FakeWorld([player]);
  const target = eligible(new FakeEntity("mob-cleanup"));
  recordPlayerCombatContribution(target, player, 5);
  const result = awardSoulEssenceForHostileDeath(world, target);
  assert.equal(result.ok, true);
  assert.equal(result.awarded, 1);
  player.setDynamicProperty(SOUL_ESSENCE_PENDING_PROPERTY, JSON.stringify(["mob-cleanup"]));
  assert.deepEqual(recoverPendingSoulEssenceRewards(player), { ok: true, recovered: 0 });
  assert.equal(readProfile(player).profile.soulEssence, 1);
});

test("a hostile death requires at least three points of direct player damage", () => {
  clearSoulEssenceCombatContributions();
  const player = new FakePlayer("player-1");
  const world = new FakeWorld([player]);
  const target = eligible(new FakeEntity("mob-low"));
  recordPlayerCombatContribution(target, player, 2.99);
  assert.equal(awardSoulEssenceForHostileDeath(world, target).awarded, 0);
  assert.equal(readProfile(player).profile.soulEssence, 0);
});

test("duplicate death callbacks cannot credit the same target twice", () => {
  clearSoulEssenceCombatContributions();
  const player = new FakePlayer("player-1");
  const world = new FakeWorld([player]);
  const target = eligible(new FakeEntity("mob-duplicate"));
  recordPlayerCombatContribution(target, player, 6);
  assert.equal(awardSoulEssenceForHostileDeath(world, target).awarded, 1);
  assert.equal(awardSoulEssenceForHostileDeath(world, target).awarded, 0);
  assert.equal(readProfile(player).profile.soulEssence, 1);
});

test("daily cap is enforced across kills and resets on the next world day", () => {
  clearSoulEssenceCombatContributions();
  const player = new FakePlayer("player-1");
  const world = new FakeWorld([player]);
  for (let index = 0; index < SOUL_ESSENCE_DAILY_CAP; index += 1) {
    const target = eligible(new FakeEntity("mob-" + index));
    recordPlayerCombatContribution(target, player, 6);
    assert.equal(awardSoulEssenceForHostileDeath(world, target).awarded, 1);
  }
  const capped = eligible(new FakeEntity("mob-capped"));
  recordPlayerCombatContribution(capped, player, 6);
  assert.equal(awardSoulEssenceForHostileDeath(world, capped).capped, true);
  assert.equal(readProfile(player).profile.soulEssence, SOUL_ESSENCE_DAILY_CAP);

  world.time += 24000;
  const nextDay = eligible(new FakeEntity("mob-next-day"));
  recordPlayerCombatContribution(nextDay, player, 6);
  assert.equal(awardSoulEssenceForHostileDeath(world, nextDay).awarded, 1);
  assert.equal(readProfile(player).profile.soulEssence, SOUL_ESSENCE_DAILY_CAP + 1);
});

test("PvP, passive mobs, Arcanum undead, and non-natural hostile spawns cannot reward essence", () => {
  clearSoulEssenceCombatContributions();
  const player = new FakePlayer("player-1");
  const pvp = new FakeEntity("other-player", "minecraft:player", ["player"]);
  const passive = new FakeEntity("cow", "minecraft:cow", ["animal"]);
  const undead = new FakeEntity("undead", "arcanum:skeleton_warrior", ["monster", "arcanum_undead"]);
  const world = new FakeWorld([player]);
  const natural = eligible(new FakeEntity("natural"));
  const eggSpawned = new FakeEntity("egg");
  recordPlayerCombatContribution(natural, pvp, 20);
  recordPlayerCombatContribution(passive, player, 20);
  recordPlayerCombatContribution(undead, player, 20);
  recordPlayerCombatContribution(eggSpawned, player, 20);
  assert.equal(awardSoulEssenceForHostileDeath(world, natural).awarded, 0);
  assert.equal(readProfile(player).profile.soulEssence, 0);
});

test("reward requires online top contributor and fails closed on malformed daily state", () => {
  clearSoulEssenceCombatContributions();
  const player = new FakePlayer("player-1");
  const world = new FakeWorld([]);
  const target = eligible(new FakeEntity("mob-offline"));
  recordPlayerCombatContribution(target, player, 6);
  assert.equal(awardSoulEssenceForHostileDeath(world, target).reason, "contributor_offline");

  const online = new FakeWorld([player]);
  const malformed = eligible(new FakeEntity("mob-corrupt"));
  recordPlayerCombatContribution(malformed, player, 6);
  player.properties.set(SOUL_ESSENCE_DAILY_LIMIT_PROPERTY, "{broken");
  assert.equal(awardSoulEssenceForHostileDeath(online, malformed).error, "soul_essence_daily_json_invalid");
  assert.equal(readProfile(player).profile.soulEssence, 0);
});

test("daily quota and target claim are committed before resource credit to prevent duplication", () => {
  clearSoulEssenceCombatContributions();
  const player = new FakePlayer("player-1");
  player.setDynamicProperty = () => { throw new Error("simulated property failure"); };
  const world = new FakeWorld([player]);
  const target = eligible(new FakeEntity("mob-write-fail"));
  recordPlayerCombatContribution(target, player, 6);
  assert.equal(awardSoulEssenceForHostileDeath(world, target).error, "soul_essence_daily_write_failed");
  assert.equal(readProfile(player).profile.soulEssence, 0);
});
