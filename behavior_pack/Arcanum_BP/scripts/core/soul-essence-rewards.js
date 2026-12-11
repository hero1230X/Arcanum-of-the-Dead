import { creditSoulEssenceReward } from "./player-chronicle.js";

export const SOUL_ESSENCE_ELIGIBILITY_PROPERTY = "arcanum:soul_essence_eligible";
export const SOUL_ESSENCE_PENDING_PROPERTY = "arcanum:soul_essence_pending";
export const SOUL_ESSENCE_MAX_PENDING_REWARDS = 16;
export const SOUL_ESSENCE_CLAIMED_PROPERTY = "arcanum:soul_essence_claimed";
export const SOUL_ESSENCE_DAILY_LIMIT_PROPERTY = "arcanum:soul_essence_daily";
export const SOUL_ESSENCE_REWARD_PER_KILL = 1;
export const SOUL_ESSENCE_DAILY_CAP = 10;
export const SOUL_ESSENCE_MIN_PLAYER_DAMAGE = 3;
export const SOUL_ESSENCE_MAX_TRACKED_TARGETS = 256;
export const SOUL_ESSENCE_MAX_CONTRIBUTORS_PER_TARGET = 8;
const TICKS_PER_DAY = 24000;
const MAX_TRACKED_DAMAGE = 100000;

const contributionsByTarget = new Map();

function isValidEntity(entity) {
  return Boolean(entity && entity.isValid !== false && typeof entity.id === "string");
}

function isHostileMonster(entity) {
  if (!isValidEntity(entity) || entity.typeId === "minecraft:player") return false;
  try {
    return typeof entity.matches === "function" &&
      entity.matches({ families: ["monster"] }) &&
      !entity.matches({ families: ["arcanum_undead"] });
  } catch {
    return false;
  }
}

function getProperty(entity, key) {
  try {
    return entity.getDynamicProperty(key);
  } catch {
    return undefined;
  }
}

function setVerifiedProperty(entity, key, value) {
  try {
    entity.setDynamicProperty(key, value);
    return entity.getDynamicProperty(key) === value;
  } catch {
    return false;
  }
}

export function markNaturallySpawnedHostile(entity, cause) {
  if (cause !== "Spawned" || !isHostileMonster(entity)) {
    return { ok: true, eligible: false };
  }
  if (!setVerifiedProperty(entity, SOUL_ESSENCE_ELIGIBILITY_PROPERTY, true)) {
    return { ok: false, error: "soul_essence_eligibility_write_failed" };
  }
  return { ok: true, eligible: true };
}

export function recordPlayerCombatContribution(target, player, damage) {
  if (!isHostileMonster(target) || getProperty(target, SOUL_ESSENCE_ELIGIBILITY_PROPERTY) !== true ||
      !isValidEntity(player) || player.typeId !== "minecraft:player" ||
      !Number.isFinite(damage) || damage <= 0) {
    return { ok: true, awarded: 0, ignored: true };
  }

  let contributions = contributionsByTarget.get(target.id);
  if (!contributions) {
    contributions = new Map();
    contributionsByTarget.set(target.id, contributions);
  }
  let entry = contributions.get(player.id);
  if (!entry && contributions.size >= SOUL_ESSENCE_MAX_CONTRIBUTORS_PER_TARGET) {
    return { ok: true, awarded: 0, ignored: true, reason: "contributor_limit" };
  }
  if (!entry) entry = { player, damage: 0 };
  entry.damage = Math.min(MAX_TRACKED_DAMAGE, entry.damage + damage);
  contributions.set(player.id, entry);

  while (contributionsByTarget.size > SOUL_ESSENCE_MAX_TRACKED_TARGETS) {
    const oldest = contributionsByTarget.keys().next().value;
    contributionsByTarget.delete(oldest);
  }
  return { ok: true, tracked: true };
}

function readDailyLimit(player, day) {
  let stored;
  try {
    stored = player.getDynamicProperty(SOUL_ESSENCE_DAILY_LIMIT_PROPERTY);
  } catch {
    return { ok: false, error: "soul_essence_daily_read_failed" };
  }
  if (stored === undefined) return { ok: true, day, count: 0 };
  if (typeof stored !== "string" || stored.length > 128) {
    return { ok: false, error: "soul_essence_daily_storage_invalid" };
  }

  let record;
  try {
    record = JSON.parse(stored);
  } catch {
    return { ok: false, error: "soul_essence_daily_json_invalid" };
  }
  if (!record || typeof record !== "object" || Array.isArray(record) ||
      Object.keys(record).sort().join(",") !== "count,day" ||
      !Number.isSafeInteger(record.day) || record.day < 0 ||
      !Number.isInteger(record.count) || record.count < 0 ||
      record.count > SOUL_ESSENCE_DAILY_CAP) {
    return { ok: false, error: "soul_essence_daily_record_invalid" };
  }
  if (record.day > day) return { ok: false, error: "soul_essence_clock_moved_backwards" };
  return record.day === day
    ? { ok: true, day, count: record.count }
    : { ok: true, day, count: 0 };
}

function writeDailyLimit(player, record) {
  const serialized = JSON.stringify(record);
  try {
    player.setDynamicProperty(SOUL_ESSENCE_DAILY_LIMIT_PROPERTY, serialized);
    return player.getDynamicProperty(SOUL_ESSENCE_DAILY_LIMIT_PROPERTY) === serialized;
  } catch {
    return false;
  }
}

function readPendingRewards(player) {
  let stored;
  try { stored = player.getDynamicProperty(SOUL_ESSENCE_PENDING_PROPERTY); }
  catch { return { ok: false, error: "soul_essence_pending_read_failed" }; }
  if (stored === undefined) return { ok: true, rewards: [] };
  if (typeof stored !== "string" || stored.length > 4096) {
    return { ok: false, error: "soul_essence_pending_storage_invalid" };
  }
  let rewards;
  try { rewards = JSON.parse(stored); }
  catch { return { ok: false, error: "soul_essence_pending_json_invalid" }; }
  if (!Array.isArray(rewards) || rewards.length > SOUL_ESSENCE_MAX_PENDING_REWARDS ||
      rewards.some((id) => typeof id !== "string" || id.length === 0 || id.length > 128) ||
      new Set(rewards).size !== rewards.length) {
    return { ok: false, error: "soul_essence_pending_record_invalid" };
  }
  return { ok: true, rewards };
}

function writePendingRewards(player, rewards) {
  const serialized = JSON.stringify(rewards);
  try {
    player.setDynamicProperty(SOUL_ESSENCE_PENDING_PROPERTY, serialized);
    return player.getDynamicProperty(SOUL_ESSENCE_PENDING_PROPERTY) === serialized;
  } catch { return false; }
}

export function recoverPendingSoulEssenceRewards(player) {
  const pending = readPendingRewards(player);
  if (!pending.ok) return pending;
  let recovered = 0;
  for (const rewardId of pending.rewards) {
    const credit = creditSoulEssenceReward(player, rewardId);
    if (!credit.ok) return { ok: false, error: "soul_essence_recovery_credit_failed", cause: credit.error, recovered };
    const remaining = pending.rewards.filter((id) => id !== rewardId);
    if (!writePendingRewards(player, remaining)) {
      return { ok: false, error: "soul_essence_recovery_cleanup_failed", recovered };
    }
    pending.rewards = remaining;
    if (!credit.duplicate) recovered += 1;
  }
  return { ok: true, recovered };
}

function findOnlinePlayer(world, playerId) {
  try {
    return world.getAllPlayers().find((player) =>
      player.id === playerId && isValidEntity(player) && player.typeId === "minecraft:player"
    );
  } catch {
    return undefined;
  }
}

export function awardSoulEssenceForHostileDeath(world, target) {
  if (!isHostileMonster(target) ||
      getProperty(target, SOUL_ESSENCE_ELIGIBILITY_PROPERTY) !== true) {
    contributionsByTarget.delete(target?.id);
    return { ok: true, awarded: 0, ignored: true };
  }
  if (getProperty(target, SOUL_ESSENCE_CLAIMED_PROPERTY) === true) {
    contributionsByTarget.delete(target.id);
    return { ok: true, awarded: 0, duplicate: true };
  }

  const contributions = contributionsByTarget.get(target.id);
  contributionsByTarget.delete(target.id);
  if (!contributions || contributions.size === 0) {
    return { ok: true, awarded: 0, ignored: true };
  }

  let leader;
  for (const entry of contributions.values()) {
    if (!leader || entry.damage > leader.damage) leader = entry;
  }
  if (!leader || leader.damage < SOUL_ESSENCE_MIN_PLAYER_DAMAGE) {
    return { ok: true, awarded: 0, ignored: true };
  }

  const player = findOnlinePlayer(world, leader.player.id);
  if (!player) return { ok: true, awarded: 0, ignored: true, reason: "contributor_offline" };

  let absoluteTime;
  try {
    absoluteTime = world.getAbsoluteTime();
  } catch {
    return { ok: false, error: "soul_essence_world_time_unavailable" };
  }
  if (!Number.isSafeInteger(absoluteTime) || absoluteTime < 0) {
    return { ok: false, error: "soul_essence_world_time_invalid" };
  }
  const day = Math.floor(absoluteTime / TICKS_PER_DAY);
  const daily = readDailyLimit(player, day);
  if (!daily.ok) return daily;
  const recovery = recoverPendingSoulEssenceRewards(player);
  if (!recovery.ok) return { ok: false, error: "soul_essence_pending_recovery_required", cause: recovery.error };
  const remainingPending = readPendingRewards(player);
  if (!remainingPending.ok || remainingPending.rewards.length > 0) {
    return { ok: false, error: "soul_essence_pending_recovery_required" };
  }
  if (daily.count >= SOUL_ESSENCE_DAILY_CAP) {
    return { ok: true, awarded: 0, capped: true };
  }

  // Reserve the daily slot and entity claim before queuing an idempotent profile credit.
  const nextDaily = { day, count: daily.count + 1 };
  if (!writeDailyLimit(player, nextDaily)) {
    return { ok: false, error: "soul_essence_daily_write_failed" };
  }
  if (!setVerifiedProperty(target, SOUL_ESSENCE_CLAIMED_PROPERTY, true)) {
    return { ok: false, error: "soul_essence_claim_write_failed" };
  }

  const pending = readPendingRewards(player);
  if (!pending.ok) return pending;
  if (!pending.rewards.includes(target.id)) {
    if (pending.rewards.length >= SOUL_ESSENCE_MAX_PENDING_REWARDS) {
      return { ok: false, error: "soul_essence_pending_capacity_reached" };
    }
    pending.rewards.push(target.id);
    if (!writePendingRewards(player, pending.rewards)) {
      return { ok: false, error: "soul_essence_pending_write_failed" };
    }
  }

  const credit = creditSoulEssenceReward(player, target.id);
  if (!credit.ok) {
    return { ok: false, error: "soul_essence_credit_pending_recovery", cause: credit.error };
  }
  const remaining = pending.rewards.filter((id) => id !== target.id);
  if (!writePendingRewards(player, remaining)) {
    // The profile receipt makes a later retry safe; leave the pending ID for cleanup.
    return { ok: false, error: "soul_essence_pending_cleanup_failed", awarded: credit.duplicate ? 0 : 1 };
  }

  if (!credit.duplicate) {
    try {
      player.sendMessage("§5You recovered 1 Soul Essence from the fallen hostile.");
    } catch {
      // The reward is already committed; notification failure is non-fatal.
    }
  }
  return { ok: true, awarded: credit.duplicate ? 0 : SOUL_ESSENCE_REWARD_PER_KILL, duplicate: credit.duplicate === true, playerId: player.id, dailyCount: nextDaily.count };
}

export function clearSoulEssenceCombatContributions() {
  contributionsByTarget.clear();
}
