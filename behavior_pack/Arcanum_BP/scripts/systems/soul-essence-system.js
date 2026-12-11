import { logger } from "../core/logger.js";
import { registerSystem } from "../core/registry.js";
import {
  awardSoulEssenceForHostileDeath,
  markNaturallySpawnedHostile,
  recordPlayerCombatContribution,
} from "../core/soul-essence-rewards.js";

function handleSpawn(event) {
  const result = markNaturallySpawnedHostile(event?.entity, event?.cause);
  if (!result.ok) {
    logger.error("Soul Essence eligibility could not be recorded for a natural hostile spawn.", {
      reason: result.error,
    });
  }
}

function handleHurt(event) {
  const result = recordPlayerCombatContribution(
    event?.hurtEntity,
    event?.damageSource?.damagingEntity,
    event?.damage,
  );
  if (!result.ok) {
    logger.error("Soul Essence combat contribution could not be recorded.", { reason: result.error });
  }
}

function handleDeath(world, event) {
  const result = awardSoulEssenceForHostileDeath(world, event?.deadEntity);
  if (!result.ok) {
    logger.error("Soul Essence reward could not be committed; a persisted pending credit will be retried on player join when available.", {
      reason: result.error,
    });
  }
}

export function registerSoulEssenceSystem(_systemApi, world) {
  registerSystem("soul-essence-combat-rewards", ({ world: activeWorld }) => {
    if (!activeWorld?.afterEvents?.entitySpawn ||
        !activeWorld?.afterEvents?.entityHurt ||
        !activeWorld?.afterEvents?.entityDie) {
      throw new Error("Soul Essence reward events are unavailable");
    }
    activeWorld.afterEvents.entitySpawn.subscribe(handleSpawn);
    activeWorld.afterEvents.entityHurt.subscribe(handleHurt);
    activeWorld.afterEvents.entityDie.subscribe((event) => handleDeath(activeWorld, event));
  });
}
