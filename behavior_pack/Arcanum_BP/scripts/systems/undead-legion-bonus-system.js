import { logger } from "../core/logger.js";
import { registerSystem } from "../core/registry.js";
import { ARMY_OWNER_PROPERTY } from "../core/army-ownership.js";
import { isRegisteredArmyUnit } from "../core/army-registry.js";
import {
  calculateLegionResonance,
  LEGION_RESONANCE_RADIUS,
  UNDEAD_COMBAT_RECOVERY_DELAY_TICKS,
  UNDEAD_RECOVERY_INTERVAL_TICKS,
} from "../core/undead-legion-bonuses.js";

const SKELETON_WARRIOR_ID = "arcanum:skeleton_warrior";
const DIMENSIONS = ["overworld", "nether", "the_end"];
const lastCombatTick = new Map();
const lastRecoveryTick = new Map();

function ownerIdOf(entity) {
  try {
    const value = entity.getDynamicProperty(ARMY_OWNER_PROPERTY);
    return typeof value === "string" && value.length > 0 ? value : undefined;
  } catch {
    return undefined;
  }
}

function isRegisteredOwnedWarrior(world, entity) {
  const ownerId = ownerIdOf(entity);
  if (!ownerId || !entity || entity.isValid === false) return false;
  const result = isRegisteredArmyUnit(world, entity.id, ownerId);
  return result.ok && result.registered;
}

function markCombat(entity, tick) {
  if (entity?.typeId !== SKELETON_WARRIOR_ID || entity.isValid === false) return;
  lastCombatTick.set(entity.id, tick);
}

function nearbyAllies(world, entity) {
  const ownerId = ownerIdOf(entity);
  if (!ownerId) return [];
  try {
    return entity.dimension.getEntities({
      type: SKELETON_WARRIOR_ID,
      location: entity.location,
      maxDistance: LEGION_RESONANCE_RADIUS,
    }).filter((candidate) =>
      candidate.id !== entity.id &&
      candidate.isValid !== false &&
      ownerIdOf(candidate) === ownerId &&
      isRegisteredOwnedWarrior(world, candidate));
  } catch {
    return [];
  }
}

function applyResonance(entity, resonance) {
  if (!resonance.ok) return;
  try {
    if (resonance.resistance) {
      entity.addEffect("resistance", 40, { amplifier: 0, showParticles: false });
    }
    if (resonance.strength) {
      entity.addEffect("strength", 40, { amplifier: 0, showParticles: false });
    }
  } catch {
    // A missing optional effect component must not interrupt recovery for other units.
  }
}

function recoverHealth(entity, amount) {
  try {
    const health = entity.getComponent("minecraft:health");
    if (!health || typeof health.setCurrentValue !== "function") return false;
    const current = health.currentValue;
    const maximum = health.effectiveMax;
    if (!Number.isFinite(current) || !Number.isFinite(maximum) || current >= maximum) return true;
    health.setCurrentValue(Math.min(maximum, current + amount));
    return true;
  } catch {
    return false;
  }
}

function processWarrior(world, entity, tick) {
  if (!isRegisteredOwnedWarrior(world, entity)) return;
  const allies = nearbyAllies(world, entity);
  const resonance = calculateLegionResonance(allies.length);
  applyResonance(entity, resonance);

  const lastCombat = lastCombatTick.get(entity.id) ?? Number.NEGATIVE_INFINITY;
  if (tick - lastCombat < UNDEAD_COMBAT_RECOVERY_DELAY_TICKS) return;
  const lastRecovery = lastRecoveryTick.get(entity.id) ?? tick;
  if (tick - lastRecovery < UNDEAD_RECOVERY_INTERVAL_TICKS) return;
  if (recoverHealth(entity, resonance.recoveryPerInterval)) {
    lastRecoveryTick.set(entity.id, tick);
  }
}

function pruneTracking(liveIds) {
  for (const id of lastCombatTick.keys()) {
    if (!liveIds.has(id)) lastCombatTick.delete(id);
  }
  for (const id of lastRecoveryTick.keys()) {
    if (!liveIds.has(id)) lastRecoveryTick.delete(id);
  }
}

export function registerUndeadLegionBonusSystem(_systemApi, _world) {
  registerSystem("undead-legion-bonuses", ({ system, world }) => {
    if (!system || typeof system.runInterval !== "function" || !world?.afterEvents?.entityHurt) {
      throw new Error("Undead legion bonus runtime APIs are unavailable");
    }
    world.afterEvents.entityHurt.subscribe((event) => {
      const tick = system.currentTick;
      markCombat(event?.hurtEntity, tick);
      markCombat(event?.damageSource?.damagingEntity, tick);
    });
    system.runInterval(() => {
      const tick = system.currentTick;
      const liveIds = new Set();
      for (const dimensionId of DIMENSIONS) {
        try {
          const dimension = world.getDimension(dimensionId);
          for (const entity of dimension.getEntities({ type: SKELETON_WARRIOR_ID })) {
            liveIds.add(entity.id);
            processWarrior(world, entity, tick);
          }
        } catch (error) {
          logger.warn("Could not process undead legion bonuses in a dimension.", {
            dimension: dimensionId,
            reason: String(error),
          });
        }
      }
      pruneTracking(liveIds);
    }, 20);
  });
}
