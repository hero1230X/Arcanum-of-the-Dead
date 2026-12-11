import { MAX_ARMY_ENTRIES, registerArmyUnit, readArmyRegistry, countOwnedUndead, unregisterArmyUnit, isRegisteredArmyUnit } from "./army-registry.js";
import { ARMY_OWNER_PROPERTY, bindUndeadOwner, isUndeadOwnedBy } from "./army-ownership.js";
import { adjustResource } from "./economy.js";
import { applyUndeadVisualRank } from "./undead-visual-rank.js";
import {
  ARMY_MEMORIAL_RESURRECTION_PROPERTY,
  clearArmyResurrectionEntity,
  getArmyMemorialRecord,
  listArmyMemorialRecords,
  recordArmyDeath,
  refreshArmyMemorialRecord,
  removeArmyMemorialRecord,
  setArmyResurrectionEntity,
} from "./army-memorial.js";
import { ARMY_COMMANDS, setArmyCommand } from "./army-commands.js";
import { initializeUndeadProgression, readUndeadProgression, writeUndeadProgression } from "./undead-progression.js";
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
  let ownerId;
  try {
    const value = entity.getDynamicProperty(ARMY_OWNER_PROPERTY);
    if (typeof value === "string" && value.length > 0) ownerId = value;
  } catch { /* An invalid owner record is not resurrectable. */ }

  let memorial = { ok: true, recorded: false };
  if (ownerId) {
    let engineOwnerVerified = false;
    let previousMemorialId;
    try {
      const tameable = entity.getComponent("minecraft:tameable");
      engineOwnerVerified = Boolean(tameable && tameable.isTamed && tameable.tamedToPlayerId === ownerId);
      const marker = entity.getDynamicProperty(ARMY_MEMORIAL_RESURRECTION_PROPERTY);
      if (typeof marker === "string" && marker.length > 0) previousMemorialId = marker;
    } catch { /* Unverifiable engine ownership is not eligible for resurrection. */ }
    const registration = isRegisteredArmyUnit(world, entity.id, ownerId);
    const progression = readUndeadProgression(entity);
    if (engineOwnerVerified && registration.ok && registration.registered && progression.ok) {
      if (previousMemorialId) {
        const refreshed = refreshArmyMemorialRecord(
          world, ownerId, previousMemorialId, entity, progression.progression
        );
        memorial = refreshed.error === "army_memorial_record_not_found"
          ? recordArmyDeath(world, entity, ownerId, progression.progression)
          : refreshed;
      } else {
        memorial = recordArmyDeath(world, entity, ownerId, progression.progression);
      }
    }
  }
  const removed = unregisterArmyUnit(world, entity.id);
  if (!removed.ok) return removed;
  if (!memorial.ok) return { ok: false, error: memorial.error, removed: removed.removed };
  return memorial.recorded === true || memorial.refreshed === true
    ? {
      ok: true,
      removed: removed.removed,
      memorialRecorded: true,
      ...(memorial.refreshed === true ? { memorialRefreshed: true } : {}),
    }
    : { ok: true, removed: removed.removed };
}

export const SKELETON_WARRIOR_RESURRECTION_COST = 25;

function findMemorialEntity(world, recordId, entityId) {
  for (const dimensionId of ["overworld", "nether", "the_end"]) {
    try {
      const dimension = world.getDimension(dimensionId);
      for (const entity of dimension.getEntities({ type: SKELETON_WARRIOR_ID })) {
        if (!entity || entity.isValid === false) continue;
        if (entityId && entity.id === entityId) return entity;
        if (entity.getDynamicProperty(ARMY_MEMORIAL_RESURRECTION_PROPERTY) === recordId) return entity;
      }
    } catch {
      // Only loaded entities can be reconciled; unavailable dimensions are skipped.
    }
  }
  return undefined;
}

function finalizeResurrection(world, player, record, unit) {
  if (!unit || unit.isValid === false ||
      unit.getDynamicProperty(ARMY_MEMORIAL_RESURRECTION_PROPERTY) !== record.recordId ||
      !isUndeadOwnedBy(unit, player)) {
    return { ok: false, error: "army_resurrection_entity_verification_failed" };
  }
  const registered = isRegisteredArmyUnit(world, unit.id, player.id);
  if (!registered.ok) return registered;
  if (!registered.registered) {
    const added = registerArmyUnit(world, unit.id, player.id);
    if (!added.ok) return added;
  }
  const removed = removeArmyMemorialRecord(world, player.id, record.recordId);
  if (!removed.ok) {
    return { ok: false, error: "army_memorial_cleanup_failed", cause: removed.error, entityId: unit.id };
  }
  return { ok: true, resurrected: true, recovered: true, entityId: unit.id, progression: record };
}

function rollbackResurrection(world, player, record, unit, cause) {
  let removed = false;
  try {
    unit.remove();
    removed = unit.isValid === false;
  } catch {
    removed = unit.isValid === false;
  }
  if (!removed) {
    let recoverable = false;
    try {
      recoverable = unit.getDynamicProperty(ARMY_MEMORIAL_RESURRECTION_PROPERTY) === record.recordId &&
        isUndeadOwnedBy(unit, player) && readUndeadProgression(unit).ok;
    } catch { /* Do not register an entity whose ownership or progression cannot be verified. */ }
    if (recoverable) {
      const reserved = setArmyResurrectionEntity(world, player.id, record.recordId, unit.id);
      const registered = reserved.ok ? registerArmyUnit(world, unit.id, player.id) : reserved;
      return {
        ok: false,
        error: "army_resurrection_rollback_incomplete",
        cause,
        reservationSaved: reserved.ok,
        registrationSaved: registered.ok,
        entityId: unit.id,
      };
    }
    return { ok: false, error: "army_resurrection_rollback_incomplete", cause, entityId: unit.id };
  }
  clearArmyResurrectionEntity(world, player.id, record.recordId, unit.id);
  const refund = adjustResource(player, "necrotic_energy", SKELETON_WARRIOR_RESURRECTION_COST, "credit");
  return refund.ok
    ? { ok: false, error: cause }
    : { ok: false, error: "army_resurrection_refund_failed", cause, refundError: refund.error };
}

export function listOwnedArmyMemorial(world, player) {
  if (!isValidPlayer(player)) return { ok: false, error: "commander_invalid" };
  return listArmyMemorialRecords(world, player.id);
}

export function resurrectSkeletonWarrior(world, player, recordId) {
  if (!isValidPlayer(player) || typeof recordId !== "string" || recordId.length < 1 || recordId.length > 128) {
    return { ok: false, error: "army_resurrection_input_invalid" };
  }
  const loaded = getArmyMemorialRecord(world, player.id, recordId);
  if (!loaded.ok) return loaded;
  const record = loaded.record;

  if (record.resurrectionEntityId !== null) {
    const registered = isRegisteredArmyUnit(world, record.resurrectionEntityId, player.id);
    if (!registered.ok) return registered;
    if (registered.registered) {
      const registeredUnit = findMemorialEntity(world, record.recordId, record.resurrectionEntityId);
      if (!registeredUnit) return { ok: false, error: "army_resurrection_recovery_pending" };
      return finalizeResurrection(world, player, record, registeredUnit);
    }
    const pendingUnit = findMemorialEntity(world, record.recordId, record.resurrectionEntityId);
    if (!pendingUnit) {
      return { ok: false, error: "army_resurrection_recovery_pending" };
    }
    return finalizeResurrection(world, player, record, pendingUnit);
  }

  const orphaned = findMemorialEntity(world, record.recordId);
  if (orphaned) {
    const reserved = setArmyResurrectionEntity(world, player.id, record.recordId, orphaned.id);
    if (!reserved.ok) return reserved;
    return finalizeResurrection(world, player, record, orphaned);
  }

  const roster = readArmyRegistry(world);
  if (!roster.ok) return roster;
  const ownedCount = countOwnedUndead(world, player.id);
  if (!ownedCount.ok) return ownedCount;
  if (ownedCount.count >= 3) return { ok: false, error: "army_capacity_reached" };
  if (roster.registry.units.length >= MAX_ARMY_ENTRIES) {
    return { ok: false, error: "army_world_capacity_reached" };
  }

  const spend = adjustResource(player, "necrotic_energy", SKELETON_WARRIOR_RESURRECTION_COST, "spend");
  if (!spend.ok) return spend.error === "insufficient_resource"
    ? { ok: false, error: "army_resurrection_energy_insufficient" }
    : spend;

  const location = spawnLocationFor(player);
  if (!location) {
    const refund = adjustResource(player, "necrotic_energy", SKELETON_WARRIOR_RESURRECTION_COST, "credit");
    return refund.ok
      ? { ok: false, error: "summon_location_invalid" }
      : { ok: false, error: "army_resurrection_refund_failed", cause: "summon_location_invalid", refundError: refund.error };
  }

  let unit;
  try {
    unit = player.dimension.spawnEntity(SKELETON_WARRIOR_ID, location);
  } catch {
    const refund = adjustResource(player, "necrotic_energy", SKELETON_WARRIOR_RESURRECTION_COST, "credit");
    return refund.ok
      ? { ok: false, error: "summon_spawn_failed" }
      : { ok: false, error: "army_resurrection_refund_failed", cause: "summon_spawn_failed", refundError: refund.error };
  }
  if (!unit || typeof unit.id !== "string") {
    const refund = adjustResource(player, "necrotic_energy", SKELETON_WARRIOR_RESURRECTION_COST, "credit");
    return refund.ok
      ? { ok: false, error: "summon_spawn_failed" }
      : { ok: false, error: "army_resurrection_refund_failed", cause: "summon_spawn_failed", refundError: refund.error };
  }

  const ownership = bindUndeadOwner(unit, player);
  if (!ownership.ok) return rollbackResurrection(world, player, record, unit, ownership.error);
  const restoredProgression = {
    schemaVersion: 1,
    baseTier: record.baseTier,
    rank: record.rank,
    battleMerit: record.battleMerit,
    evolutionPath: record.evolutionPath,
    pendingNotifications: [...record.pendingNotifications],
  };
  const progression = writeUndeadProgression(unit, restoredProgression);
  if (!progression.ok) return rollbackResurrection(world, player, record, unit, progression.error);
  const visual = applyUndeadVisualRank(unit, record.rank, record.evolutionPath);
  if (!visual.ok) return rollbackResurrection(world, player, record, unit, visual.error);
  try {
    unit.setDynamicProperty(ARMY_MEMORIAL_RESURRECTION_PROPERTY, record.recordId);
    if (unit.getDynamicProperty(ARMY_MEMORIAL_RESURRECTION_PROPERTY) !== record.recordId) {
      return rollbackResurrection(world, player, record, unit, "army_resurrection_marker_write_failed");
    }
    unit.nameTag = record.name;
  } catch {
    return rollbackResurrection(world, player, record, unit, "army_resurrection_marker_write_failed");
  }

  const reserved = setArmyResurrectionEntity(world, player.id, record.recordId, unit.id);
  if (!reserved.ok) {
    return { ok: false, error: "army_resurrection_recovery_pending", cause: reserved.error, entityId: unit.id };
  }
  const registration = registerArmyUnit(world, unit.id, player.id);
  if (!registration.ok) {
    return { ok: false, error: "army_resurrection_recovery_pending", cause: registration.error, entityId: unit.id };
  }
  const removed = removeArmyMemorialRecord(world, player.id, record.recordId);
  if (!removed.ok) {
    return { ok: false, error: "army_memorial_cleanup_failed", cause: removed.error, entityId: unit.id };
  }
  return {
    ok: true,
    resurrected: true,
    recovered: false,
    entityId: unit.id,
    ownedCount: registration.count,
    progression: restoredProgression,
    necroticEnergySpent: SKELETON_WARRIOR_RESURRECTION_COST,
  };
}


export function findLoadedOwnedSkeletonWarriors(world, player) {
  if (!isValidPlayer(player)) return { ok: false, error: "commander_invalid" };
  const registry = readArmyRegistry(world);
  if (!registry.ok) return registry;
  const registeredIds = new Set(
    registry.registry.units
      .filter((record) => record.ownerId === player.id)
      .map((record) => record.entityId)
  );

  const found = [];
  for (const dimensionId of ["overworld", "nether", "the_end"]) {
    try {
      const dimension = world.getDimension(dimensionId);
      const entities = dimension.getEntities({ type: SKELETON_WARRIOR_ID });
      for (const unit of entities) {
        if (!unit || unit.isValid === false || !registeredIds.has(unit.id) ||
            !isUndeadOwnedBy(unit, player)) continue;
        found.push(unit);
      }
    } catch {
      // An inaccessible dimension contributes no currently selectable units.
    }
  }
  return { ok: true, units: found.slice(0, 3), registeredCount: registeredIds.size };
}

export function commandAllOwnedSkeletonWarriors(world, player, nextCommand) {
  if (!ARMY_COMMANDS.includes(nextCommand)) {
    return { ok: false, error: "army_command_unknown" };
  }
  const loaded = findLoadedOwnedSkeletonWarriors(world, player);
  if (!loaded.ok) return loaded;
  if (loaded.units.length === 0) {
    return { ok: false, error: "army_no_loaded_owned_units", registeredCount: loaded.registeredCount };
  }

  const results = loaded.units.map((unit) => ({
    entityId: unit.id,
    result: setArmyCommand(world, unit, player, nextCommand),
  }));
  const succeeded = results.filter((entry) => entry.result.ok).length;
  return {
    ok: succeeded > 0,
    command: nextCommand,
    succeeded,
    failed: results.length - succeeded,
    total: results.length,
    errors: results.filter((entry) => !entry.result.ok).map((entry) => entry.result.error),
  };
}

export function recallOwnedSkeletonWarriors(world, player) {
  return commandAllOwnedSkeletonWarriors(world, player, "follow");
}

export function dismissOwnedSkeletonWarrior(world, player, unit) {
  if (!isValidPlayer(player) || !unit || unit.typeId !== SKELETON_WARRIOR_ID ||
      typeof unit.id !== "string" || unit.isValid === false) {
    return { ok: false, error: "army_dismiss_input_invalid" };
  }
  if (!isUndeadOwnedBy(unit, player)) {
    return { ok: false, error: "army_owner_mismatch" };
  }
  const registered = isRegisteredArmyUnit(world, unit.id, player.id);
  if (!registered.ok) return registered;
  if (!registered.registered) return { ok: false, error: "army_unit_not_registered" };

  const removedFromRegistry = unregisterArmyUnit(world, unit.id);
  if (!removedFromRegistry.ok) return removedFromRegistry;

  try {
    unit.remove();
  } catch {
    if (unit.isValid === false) {
      return { ok: true, dismissed: true, entityId: unit.id };
    }
    const rollback = registerArmyUnit(world, unit.id, player.id);
    return rollback.ok
      ? { ok: false, error: "army_dismiss_failed" }
      : { ok: false, error: "army_dismiss_rollback_failed", cause: rollback.error };
  }

  return { ok: true, dismissed: true, entityId: unit.id };
}
