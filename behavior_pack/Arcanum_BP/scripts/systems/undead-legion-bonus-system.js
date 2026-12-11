import { EntityDamageCause } from "@minecraft/server";
import { logger } from "../core/logger.js";
import { registerSystem } from "../core/registry.js";
import { ARMY_OWNER_PROPERTY } from "../core/army-ownership.js";
import { readUndeadProgression } from "../core/undead-progression.js";
import { getUndeadEvolutionProfile } from "../core/undead-evolution.js";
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
const lastSweepTick = new Map();
const sweepingWarriors = new Set();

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

function matchesMonster(entity) {
  try {
    return Boolean(entity && entity.typeId !== "minecraft:player" &&
      entity.matches({ families: ["monster"] }) &&
      !entity.matches({ families: ["arcanum_undead"] }));
  } catch {
    return false;
  }
}

function applySoulrenderSweep(world, attacker, primaryTarget, tick) {
  if (!isRegisteredOwnedWarrior(world, attacker) || !matchesMonster(primaryTarget) ||
      sweepingWarriors.has(attacker.id)) return;
  const loaded = readUndeadProgression(attacker);
  if (!loaded.ok || loaded.progression.rank !== "legendary" ||
      loaded.progression.evolutionPath !== "grave_reaver") return;
  const profile = getUndeadEvolutionProfile("legendary", "grave_reaver");
  const ability = profile?.ability;
  if (!ability || ability.kind !== "combat_surge") return;
  const lastSweep = lastSweepTick.get(attacker.id) ?? Number.NEGATIVE_INFINITY;
  if (tick - lastSweep < ability.sweepCooldownTicks) return;

  lastSweepTick.set(attacker.id, tick);
  sweepingWarriors.add(attacker.id);
  try {
    const secondaryTargets = attacker.dimension.getEntities({
      location: attacker.location,
      maxDistance: ability.sweepRadius,
    }).filter((candidate) =>
      candidate.id !== attacker.id &&
      candidate.id !== primaryTarget.id &&
      candidate.isValid !== false &&
      matchesMonster(candidate)
    ).slice(0, ability.sweepTargets);
    for (const target of secondaryTargets) {
      try {
        target.applyDamage(profile.stats.attack * ability.sweepDamageMultiplier, {
          cause: EntityDamageCause.entityAttack,
          damagingEntity: attacker,
        });
      } catch {
        // A target disappearing during the sweep must not abort the rest of the combat tick.
      }
    }
  } catch {
    // Sweep failure never interrupts ownership, Merit, or the primary melee attack.
  } finally {
    sweepingWarriors.delete(attacker.id);
  }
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

function distanceSquared(left, right) {
  const dx = left.x - right.x;
  const dy = left.y - right.y;
  const dz = left.z - right.z;
  return dx * dx + dy * dy + dz * dz;
}

function safelyAddEffect(entity, effect, duration, amplifier) {
  try {
    entity.addEffect(effect, duration, { amplifier, showParticles: false });
    return true;
  } catch {
    return false;
  }
}

function applyEvolutionAbility(world, entity, tick) {
  const loaded = readUndeadProgression(entity);
  if (!loaded.ok) return;
  const profile = getUndeadEvolutionProfile(loaded.progression.rank, loaded.progression.evolutionPath);
  if (!profile) return;
  const ability = profile.ability;

  if (ability.kind === "defensive_aura") {
    const radiusSquared = ability.radius * ability.radius;
    safelyAddEffect(entity, "resistance", 40, ability.resistanceAmplifier);
    for (const ally of nearbyAllies(world, entity)) {
      if (distanceSquared(ally.location, entity.location) <= radiusSquared) {
        safelyAddEffect(ally, "resistance", 40, ability.resistanceAmplifier);
      }
    }
    const ownerId = ownerIdOf(entity);
    if (ownerId) {
      try {
        const owner = world.getAllPlayers().find((player) =>
          player.id === ownerId && player.isValid !== false &&
          player.dimension?.id === entity.dimension?.id);
        if (owner && distanceSquared(owner.location, entity.location) <= radiusSquared) {
          safelyAddEffect(owner, "resistance", 40, ability.resistanceAmplifier);
        }
      } catch {
        // Owner buffs are best-effort; the warrior's own aura remains active.
      }
    }
    return;
  }

  if (ability.kind === "combat_surge") {
    const lastCombat = lastCombatTick.get(entity.id) ?? Number.NEGATIVE_INFINITY;
    if (tick - lastCombat > ability.combatWindowTicks) return;
    safelyAddEffect(entity, "strength", 40, ability.strengthAmplifier);
    safelyAddEffect(entity, "speed", 40, ability.speedAmplifier);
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
  applyEvolutionAbility(world, entity, tick);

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
  for (const id of lastSweepTick.keys()) {
    if (!liveIds.has(id)) lastSweepTick.delete(id);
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
      applySoulrenderSweep(world, event?.damageSource?.damagingEntity, event?.hurtEntity, tick);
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
