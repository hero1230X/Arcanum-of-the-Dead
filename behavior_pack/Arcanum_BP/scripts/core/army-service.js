import { MAX_ARMY_ENTRIES, registerArmyUnit, readArmyRegistry, countOwnedUndead, unregisterArmyUnit, isRegisteredArmyUnit } from "./army-registry.js";
import { bindUndeadOwner, isUndeadOwnedBy } from "./army-ownership.js";
import { setArmyCommand } from "./army-commands.js";
import { initializeUndeadProgression } from "./undead-progression.js";
import { recordPlayerEvent } from "./player-chronicle.js";
import { recordSchoolMastery } from "./school-mastery.js";

export const SKELETON_WARRIOR_ID = "arcanum:skeleton_warrior";
export const COMMAND_TARGET_RANGE = 10;

function isValidPlayer(player) {
  return Boolean(player && typeof player.id === "string" && player.isValid !== false &&
    player.dimension && player.location &&
    Number.isFinite(player.location.x) && Number.isFinite(player.location.y) &&
    Number.isFinite(player.location.z));
}

function isSafeSpawnPosition(dimension, location) {
  const blockX = Math.floor(location.x);
  const blockY = Math.floor(location.y);
  const blockZ = Math.floor(location.z);
  try {
    const feet = dimension.getBlock({ x: blockX, y: blockY, z: blockZ });
    const head = dimension.getBlock({ x: blockX, y: blockY + 1, z: blockZ });
    const support = dimension.getBlock({ x: blockX, y: blockY - 1, z: blockZ });
    return Boolean(feet && head && support && feet.isAir && head.isAir &&
      support.isLiquidBlocking("Water") && !support.isLiquid);
  } catch {
    return false;
  }
}

function spawnLocationFor(player) {
  let view;
  try {
    view = player.getViewDirection();
  } catch {
    return undefined;
  }
  if (!view || !Number.isFinite(view.x) || !Number.isFinite(view.z)) return undefined;
  const horizontalLength = Math.hypot(view.x, view.z);
  const direction = horizontalLength > 0.001
    ? { x: view.x / horizontalLength, z: view.z / horizontalLength }
    : { x: 0, z: 1 };
  const perpendicular = { x: -direction.z, z: direction.x };
  const distances = [1.8, 2.5, 1.2, 3.2];
  const lateralOffsets = [0, 0.8, -0.8];
  const baseY = Math.floor(player.location.y);

  for (const distance of distances) {
    for (const lateral of lateralOffsets) {
      const location = {
        x: player.location.x + direction.x * distance + perpendicular.x * lateral,
        y: baseY,
        z: player.location.z + direction.z * distance + perpendicular.z * lateral,
      };
      if (isSafeSpawnPosition(player.dimension, location)) return location;
    }
  }
  return undefined;
}

export function summonSkeletonWarrior(world, player) {
  if (!isValidPlayer(player)) return { ok: false, error: "summoner_invalid" };

  const roster = readArmyRegistry(world);
  if (!roster.ok) return roster;
  const ownedCount = countOwnedUndead(world, player.id);
  if (!ownedCount.ok) return ownedCount;
  if (ownedCount.count >= 3) return { ok: false, error: "army_capacity_reached" };
  if (roster.registry.units.length >= MAX_ARMY_ENTRIES) {
    return { ok: false, error: "army_world_capacity_reached" };
  }

  const location = spawnLocationFor(player);
  if (!location) return { ok: false, error: "summon_location_invalid" };

  let unit;
  try {
    unit = player.dimension.spawnEntity(SKELETON_WARRIOR_ID, location);
  } catch {
    return { ok: false, error: "summon_spawn_failed" };
  }
  if (!unit || typeof unit.id !== "string") {
    return { ok: false, error: "summon_spawn_failed" };
  }

  const ownership = bindUndeadOwner(unit, player);
  if (!ownership.ok) {
    try { unit.remove(); } catch { /* Failed spawn cleanup is best-effort. */ }
    return ownership;
  }

  const progression = initializeUndeadProgression(unit, "tier_1");
  if (!progression.ok) {
    try { unit.remove(); } catch { /* Do not keep an owned unit without valid progression state. */ }
    return progression;
  }

  const registration = registerArmyUnit(world, unit.id, player.id);
  if (!registration.ok) {
    try { unit.remove(); } catch { /* Do not keep an unregistered owned unit. */ }
    return registration;
  }

  try {
    unit.nameTag = "Skeleton Warrior";
  } catch {
    // Name presentation is optional; ownership and registry are already committed.
  }
  const chronicle = recordPlayerEvent(player, "skeleton_warrior_raised");
  const mastery = recordSchoolMastery(player, "necromancy");
  return {
    ok: true,
    entityId: unit.id,
    ownedCount: registration.count,
    chronicleRecorded: chronicle.ok,
    unlockedAchievements: chronicle.ok ? chronicle.unlockedAchievements : [],
    schoolMasteryRecorded: mastery.ok,
    schoolMasteryPoints: mastery.ok ? mastery.points : undefined,
  };
}

export function commandNearestSkeletonWarrior(world, player, nextCommand) {
  if (!isValidPlayer(player)) return { ok: false, error: "commander_invalid" };

  if (typeof nextCommand !== "string") return { ok: false, error: "army_command_unknown" };

  let hits;
  try {
    hits = player.getEntitiesFromViewDirection({ maxDistance: COMMAND_TARGET_RANGE });
  } catch {
    return { ok: false, error: "command_target_query_failed" };
  }
  if (!Array.isArray(hits)) return { ok: false, error: "command_target_query_failed" };

  const candidates = hits
    .filter((hit) => hit && hit.entity && hit.entity.typeId === SKELETON_WARRIOR_ID &&
      Number.isFinite(hit.distance) && hit.distance >= 0 && hit.distance <= COMMAND_TARGET_RANGE)
    .sort((left, right) => left.distance - right.distance);

  for (const hit of candidates) {
    const unit = hit.entity;
    if (!unit || unit.isValid === false) continue;
    if (!isUndeadOwnedBy(unit, player)) {
      return { ok: false, error: "army_owner_mismatch" };
    }
    const registered = isRegisteredArmyUnit(world, unit.id, player.id);
    if (!registered.ok) return registered;
    if (!registered.registered) return { ok: false, error: "army_unit_not_registered" };
    return setArmyCommand(world, unit, player, nextCommand);
  }
  return { ok: false, error: "army_no_vanguard_in_sight" };
}

export function recordUndeadDeath(world, entity) {
  if (!entity || entity.typeId !== SKELETON_WARRIOR_ID || typeof entity.id !== "string") {
    return { ok: true, removed: false };
  }
  return unregisterArmyUnit(world, entity.id);
}
