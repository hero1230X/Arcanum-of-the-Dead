import {
  MAX_UNDEAD_BATTLE_MERIT,
  readUndeadProgression,
  writeUndeadProgression,
} from "./undead-progression.js";
import { ARMY_OWNER_PROPERTY } from "./army-ownership.js";
import { isRegisteredArmyUnit } from "./army-registry.js";
import { applyUndeadVisualRank } from "./undead-visual-rank.js";

export const DAMAGE_MERIT_PER_POINTS = 3;
export const MAX_DAMAGE_MERIT_PER_TARGET = 6;
export const KILL_PARTICIPATION_MERIT = 2;
export const SUMMONER_DEFENSE_MERIT = 2;
export const MAX_MERIT_PER_UNIT_PER_TARGET = 10;
export const MAX_TRACKED_HOSTILE_TARGETS = 256;

const RANK_THRESHOLDS = Object.freeze({
  advanced: 100,
  elite: 300,
  champion: 650,
  legendary: MAX_UNDEAD_BATTLE_MERIT,
});
const RANK_ORDER = ["standard", "advanced", "elite", "champion", "legendary"];
const contributionsByTarget = new Map();

function isValidEntity(entity) {
  return Boolean(entity && entity.isValid !== false && typeof entity.id === "string");
}

function matchesHostileMonster(entity) {
  if (!entity || entity.typeId === "minecraft:player") return false;
  try {
    return typeof entity.matches === "function" && entity.matches({ families: ["monster"] });
  } catch {
    return false;
  }
}

function isHostileMonster(entity) {
  return isValidEntity(entity) && matchesHostileMonster(entity);
}

function ownerIdFor(entity) {
  try {
    const ownerId = entity.getDynamicProperty(ARMY_OWNER_PROPERTY);
    return typeof ownerId === "string" && ownerId.length > 0 ? ownerId : undefined;
  } catch {
    return undefined;
  }
}

function isRegisteredOwnedUndead(world, entity) {
  if (!isValidEntity(entity) || entity.typeId !== "arcanum:skeleton_warrior") return false;
  const ownerId = ownerIdFor(entity);
  if (!ownerId) return false;
  const registration = isRegisteredArmyUnit(world, entity.id, ownerId);
  return registration.ok && registration.registered;
}

function rankForProgression(merit, evolutionPath) {
  if (merit >= RANK_THRESHOLDS.legendary && evolutionPath !== null) return "legendary";
  if (merit >= RANK_THRESHOLDS.champion) return "champion";
  if (merit >= RANK_THRESHOLDS.elite) return "elite";
  if (merit >= RANK_THRESHOLDS.advanced) return "advanced";
  return "standard";
}

export function getUndeadRankForMerit(merit, evolutionPath = null) {
  if (!Number.isInteger(merit) || merit < 0 || merit > MAX_UNDEAD_BATTLE_MERIT) {
    return { ok: false, error: "undead_merit_value_invalid" };
  }
  if (evolutionPath !== null &&
      evolutionPath !== "oathbound_bulwark" && evolutionPath !== "grave_reaver") {
    return { ok: false, error: "undead_evolution_path_invalid" };
  }
  return { ok: true, rank: rankForProgression(merit, evolutionPath) };
}

export function awardUndeadBattleMerit(entity, amount) {
  if (!isValidEntity(entity)) return { ok: false, error: "undead_merit_entity_invalid" };
  if (!Number.isInteger(amount) || amount <= 0 || amount > MAX_UNDEAD_BATTLE_MERIT) {
    return { ok: false, error: "undead_merit_amount_invalid" };
  }

  const loaded = readUndeadProgression(entity);
  if (!loaded.ok) return loaded;
  const previous = loaded.progression;
  const nextMerit = Math.min(MAX_UNDEAD_BATTLE_MERIT, previous.battleMerit + amount);
  if (nextMerit === previous.battleMerit) {
    return { ok: true, awarded: 0, progression: previous, advanced: false };
  }

  const nextRank = rankForProgression(nextMerit, previous.evolutionPath);
  const oldIndex = RANK_ORDER.indexOf(previous.rank);
  const newIndex = RANK_ORDER.indexOf(nextRank);
  const notifications = [...previous.pendingNotifications];
  for (let index = oldIndex + 1; index <= newIndex; index += 1) {
    const rank = RANK_ORDER[index];
    if (rank !== "standard" && !notifications.includes(rank)) notifications.push(rank);
  }

  const updated = {
    ...previous,
    battleMerit: nextMerit,
    rank: nextRank,
    pendingNotifications: notifications,
  };
  const saved = writeUndeadProgression(entity, updated);
  if (!saved.ok) return saved;
  const visualSync = nextRank !== previous.rank ? applyUndeadVisualRank(entity, nextRank, updated.evolutionPath) : { ok: true, changed: false };
  return {
    ok: true, awarded: nextMerit - previous.battleMerit, progression: updated,
    advanced: newIndex > oldIndex, previousRank: previous.rank, newRank: nextRank, visualSync,
  };
}

function getTargetContributions(targetId) {
  let contributions = contributionsByTarget.get(targetId);
  if (!contributions) {
    contributions = new Map();
    contributionsByTarget.set(targetId, contributions);
  }
  return contributions;
}

function trimTrackedTargets() {
  while (contributionsByTarget.size > MAX_TRACKED_HOSTILE_TARGETS) {
    const oldest = contributionsByTarget.keys().next().value;
    contributionsByTarget.delete(oldest);
  }
}

export function recordUndeadDamage(world, attacker, target, damage) {
  if (!isHostileMonster(target) || !isRegisteredOwnedUndead(world, attacker) ||
      !Number.isFinite(damage) || damage <= 0) {
    return { ok: true, awarded: 0, ignored: true };
  }

  const contributions = getTargetContributions(target.id);
  const existing = contributions.get(attacker.id) || {
    entity: attacker,
    ownerId: ownerIdFor(attacker),
    damage: 0,
    damageMerit: 0,
    bonusMerit: 0,
    protectedOwners: new Set(),
  };
  const previousMerit = existing.damageMerit;
  existing.damage = Math.min(DAMAGE_MERIT_PER_POINTS * MAX_DAMAGE_MERIT_PER_TARGET,
    existing.damage + damage);
  existing.damageMerit = Math.min(MAX_DAMAGE_MERIT_PER_TARGET,
    Math.floor(existing.damage / DAMAGE_MERIT_PER_POINTS));
  contributions.set(attacker.id, existing);
  trimTrackedTargets();

  const amount = existing.damageMerit - previousMerit;
  if (amount <= 0) return { ok: true, awarded: 0 };
  const result = awardUndeadBattleMerit(attacker, amount);
  return result.ok ? { ...result, targetId: target.id } : result;
}

export function recordUndeadKillParticipation(world, target, killer) {
  if (!target || !matchesHostileMonster(target)) {
    return { ok: true, awarded: 0, ignored: true };
  }
  const contributions = contributionsByTarget.get(target.id);
  if (!contributions || contributions.size === 0) return { ok: true, awarded: 0 };

  let leader;
  for (const contribution of contributions.values()) {
    if (!leader || contribution.damage > leader.damage) leader = contribution;
  }
  if (!leader || !isRegisteredOwnedUndead(world, leader.entity)) {
    contributionsByTarget.delete(target.id);
    return { ok: true, awarded: 0 };
  }

  // Prefer the credited top contributor; the engine's killer may be a projectile or unrelated entity.
  const result = awardUndeadBattleMerit(leader.entity, KILL_PARTICIPATION_MERIT);
  contributionsByTarget.delete(target.id);
  return result.ok ? { ...result, targetId: target.id, ownerId: leader.ownerId, creditedEntity: leader.entity } : result;
}

export function recordSummonerDefense(world, owner, attacker) {
  if (!isValidEntity(owner) || owner.typeId !== "minecraft:player" ||
      !isHostileMonster(attacker)) {
    return { ok: true, awarded: 0, ignored: true };
  }
  const contributions = contributionsByTarget.get(attacker.id);
  if (!contributions) return { ok: true, awarded: 0, ignored: true };

  let totalAwarded = 0;
  const results = [];
  for (const contribution of contributions.values()) {
    if (contribution.ownerId !== owner.id || contribution.protectedOwners.has(owner.id) ||
        !isRegisteredOwnedUndead(world, contribution.entity)) continue;
    contribution.protectedOwners.add(owner.id);
    const remaining = MAX_MERIT_PER_UNIT_PER_TARGET -
      contribution.damageMerit - contribution.bonusMerit;
    const amount = Math.min(SUMMONER_DEFENSE_MERIT, Math.max(0, remaining));
    if (amount === 0) continue;
    const result = awardUndeadBattleMerit(contribution.entity, amount);
    results.push(result.ok
      ? { ...result, creditedEntity: contribution.entity, ownerId: contribution.ownerId }
      : result);
    if (result.ok) {
      contribution.bonusMerit += result.awarded;
      totalAwarded += result.awarded;
    }
  }
  return { ok: results.every((result) => result.ok), awarded: totalAwarded, results };
}

export function clearUndeadCombatContributions() {
  contributionsByTarget.clear();
}

export function pendingRankNotificationMessage(entity, rank) {
  const name = typeof entity.nameTag === "string" && entity.nameTag.trim()
    ? entity.nameTag.trim()
    : "Your undead";
  const labels = {
    advanced: "Advanced",
    elite: "Elite",
    champion: "Champion",
    legendary: "Legendary",
  };
  const label = labels[rank];
  if (!label) return undefined;
  return rank === "champion"
    ? `§5${name} has reached Champion rank! Its evolution choices are now available in the Grimoire of the Grave.`
    : `§5${name} has advanced to ${label} rank.`;
}

export function getPendingRankNotifications(entity) {
  const loaded = readUndeadProgression(entity);
  return loaded.ok ? { ok: true, progression: loaded.progression } : loaded;
}

export function acknowledgeRankNotification(entity, rank) {
  const loaded = readUndeadProgression(entity);
  if (!loaded.ok) return loaded;
  if (!loaded.progression.pendingNotifications.includes(rank)) {
    return { ok: true, acknowledged: false };
  }
  const updated = {
    ...loaded.progression,
    pendingNotifications: loaded.progression.pendingNotifications.filter((item) => item !== rank),
  };
  const saved = writeUndeadProgression(entity, updated);
  return saved.ok ? { ok: true, acknowledged: true } : saved;
}

export function getRankThresholds() {
  return { ...RANK_THRESHOLDS };
}
