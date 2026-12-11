import { logger } from "../core/logger.js";
import { registerSystem } from "../core/registry.js";
import {
  acknowledgeRankNotification,
  getPendingRankNotifications,
  pendingRankNotificationMessage,
  recordSummonerDefense,
  recordUndeadDamage,
  recordUndeadKillParticipation,
} from "../core/undead-battle-merit.js";
import { ARMY_OWNER_PROPERTY } from "../core/army-ownership.js";
import { initializeUndeadProgression } from "../core/undead-progression.js";
import { applyUndeadVisualRank } from "../core/undead-visual-rank.js";

const SKELETON_WARRIOR_ID = "arcanum:skeleton_warrior";
const DIMENSIONS = ["overworld", "nether", "the_end"];

function safeOwnerId(entity) {
  try {
    const value = entity.getDynamicProperty(ARMY_OWNER_PROPERTY);
    return typeof value === "string" ? value : undefined;
  } catch {
    return undefined;
  }
}

function deliverPendingForEntity(entity, player) {
  if (!entity || entity.isValid === false || !player || player.isValid === false) return;
  if (safeOwnerId(entity) !== player.id) return;
  const initialized = initializeUndeadProgression(entity, "tier_1");
  if (!initialized.ok) return;
  const visualSync = applyUndeadVisualRank(entity, initialized.progression.rank, initialized.progression.evolutionPath);
  if (!visualSync.ok) logger.warn("An undead rank visual could not be restored.", { rank: initialized.progression.rank, reason: visualSync.error });
  const loaded = getPendingRankNotifications(entity);
  if (!loaded.ok) return;

  for (const rank of loaded.progression.pendingNotifications) {
    const message = pendingRankNotificationMessage(entity, rank);
    if (!message) continue;
    try {
      player.sendMessage(message);
    } catch {
      // Keep the notice queued if the player cannot receive it yet.
      continue;
    }
    const acknowledged = acknowledgeRankNotification(entity, rank);
    if (!acknowledged.ok) {
      logger.warn("A delivered undead rank notification could not be acknowledged.", {
        rank,
        reason: acknowledged.error,
      });
    }
  }
}

function flushPlayerNotifications(world, player) {
  for (const dimensionId of DIMENSIONS) {
    let dimension;
    try {
      dimension = world.getDimension(dimensionId);
      const entities = dimension.getEntities({ type: SKELETON_WARRIOR_ID });
      for (const entity of entities) deliverPendingForEntity(entity, player);
    } catch (error) {
      logger.warn("Could not scan a dimension for pending undead rank notifications.", {
        dimension: dimensionId,
        reason: String(error),
      });
    }
  }
}

function findOnlineOwner(world, ownerId) {
  try {
    return world.getAllPlayers().find((player) => player.id === ownerId && player.isValid !== false);
  } catch {
    return undefined;
  }
}

function deliverNewNotifications(world, entity, ownerId) {
  const player = findOnlineOwner(world, ownerId);
  if (player) deliverPendingForEntity(entity, player);
}

function handleEntityHurt(world, event) {
  const hurtEntity = event?.hurtEntity;
  const damagingEntity = event?.damageSource?.damagingEntity;
  if (!hurtEntity || !damagingEntity) return;

  if (hurtEntity.typeId === "minecraft:player" && damagingEntity.typeId !== "minecraft:player") {
    const defense = recordSummonerDefense(world, hurtEntity, damagingEntity);
    if (!defense.ok) {
      logger.warn("Summoner-defense Merit could not be recorded.", { reason: "progression_write_failed" });
      return;
    }
    for (const award of defense.results || []) {
      if (award.ok && award.awarded > 0 && award.creditedEntity && award.ownerId) {
        deliverNewNotifications(world, award.creditedEntity, award.ownerId);
      }
    }
    return;
  }

  const result = recordUndeadDamage(world, damagingEntity, hurtEntity, event.damage);
  if (!result.ok) {
    logger.warn("Undead Battle Merit could not be recorded.", { reason: result.error });
    return;
  }
  if (result.awarded > 0) {
    deliverNewNotifications(world, damagingEntity, safeOwnerId(damagingEntity));
  }
}

function handleEntityDie(world, event) {
  const result = recordUndeadKillParticipation(world, event?.deadEntity, event?.damageSource?.damagingEntity);
  if (!result.ok) {
    logger.warn("Undead kill-participation Merit could not be recorded.", { reason: result.error });
    return;
  }
  if (result.awarded > 0 && result.creditedEntity && result.ownerId) {
    deliverNewNotifications(world, result.creditedEntity, result.ownerId);
  }
}

export function registerUndeadProgressionSystem(_systemApi, world) {
  registerSystem("undead-battle-merit", ({ world: activeWorld }) => {
    if (!activeWorld?.afterEvents?.entityHurt ||
        !activeWorld?.afterEvents?.entityDie ||
        !activeWorld?.afterEvents?.playerSpawn) {
      throw new Error("Undead progression events are unavailable");
    }

    activeWorld.afterEvents.entityHurt.subscribe((event) => handleEntityHurt(activeWorld, event));
    activeWorld.afterEvents.entityDie.subscribe((event) => handleEntityDie(activeWorld, event));
    activeWorld.afterEvents.playerSpawn.subscribe((event) => {
      if (event?.player) flushPlayerNotifications(activeWorld, event.player);
    });
  });
}
