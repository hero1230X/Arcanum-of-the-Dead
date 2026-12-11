import { adjustResource, getPlayerProgress } from "../core/economy.js";
import { recordPlayerEvent } from "../core/player-chronicle.js";
import { recordSchoolMastery } from "../core/school-mastery.js";
import { isEligibleHostileMonster } from "./hostile-target.js";

export const SOUL_DRAIN_CONFIG = Object.freeze({
  resource: "necrotic_energy",
  cost: 15,
  range: 12,
  damage: 6,
  healing: 3,
  cooldownTicks: 120,
});

function findTarget(player, range) {
  let hits;
  try {
    hits = player.getEntitiesFromViewDirection({ maxDistance: range });
  } catch {
    return { ok: false, error: "target_query_failed" };
  }
  if (!Array.isArray(hits)) return { ok: false, error: "target_query_failed" };

  const ordered = hits
    .filter((hit) => hit && hit.entity && Number.isFinite(hit.distance))
    .sort((left, right) => left.distance - right.distance);

  for (const hit of ordered) {
    const target = hit.entity;
    if (!target || target.id === player.id || target.typeId === "minecraft:player" || target.isValid === false) {
      continue;
    }
    try {
      const health = target.getComponent("minecraft:health");
      if (health && Number.isFinite(health.currentValue) && health.currentValue > 0 &&
          typeof target.applyDamage === "function") {
        return { ok: true, target };
      }
    } catch {
      // Ignore entities that become invalid during target filtering.
    }
  }
  return { ok: false, error: "no_valid_target" };
}

function refundCost(player, amount) {
  return adjustResource(player, "necrotic_energy", amount, "credit");
}

export function createSoulDrainService(config = SOUL_DRAIN_CONFIG) {
  const lastCastByPlayer = new Map();

  return Object.freeze({
    cast(player, currentTick) {
      if (!player || typeof player.id !== "string" || player.isValid === false) {
        return { ok: false, error: "caster_invalid" };
      }
      if (!Number.isSafeInteger(currentTick) || currentTick < 0) {
        return { ok: false, error: "tick_invalid" };
      }

      for (const [playerId, lastTick] of lastCastByPlayer) {
        if (currentTick - lastTick >= config.cooldownTicks || currentTick < lastTick) {
          lastCastByPlayer.delete(playerId);
        }
      }
      const previousCast = lastCastByPlayer.get(player.id);
      if (previousCast !== undefined && currentTick - previousCast < config.cooldownTicks) {
        return { ok: false, error: "cooldown" };
      }

      const progress = getPlayerProgress(player);
      if (!progress.ok) return progress;
      if (progress.progress.necroticEnergy < config.cost) {
        return { ok: false, error: "insufficient_energy" };
      }

      const selection = findTarget(player, config.range);
      if (!selection.ok) return selection;

      const grantsMastery = isEligibleHostileMonster(selection.target);
      const payment = adjustResource(player, config.resource, config.cost, "spend");
      if (!payment.ok) return payment;

      let damaged = false;
      try {
        damaged = selection.target.applyDamage(config.damage, {
          cause: "magic",
          damagingEntity: player,
        });
      } catch {
        // An exception is ambiguous; do not refund and risk duplicating a completed hit.
        return { ok: false, error: "damage_execution_failed", energySpent: true };
      }

      if (!damaged) {
        const refund = refundCost(player, config.cost);
        return refund.ok
          ? { ok: false, error: "target_immune" }
          : { ok: false, error: "target_immune_refund_failed" };
      }

      let healed = 0;
      try {
        const health = player.getComponent("minecraft:health");
        if (health && Number.isFinite(health.currentValue) && Number.isFinite(health.effectiveMax)) {
          healed = Math.max(0, Math.min(config.healing, health.effectiveMax - health.currentValue));
          if (healed > 0 && !health.setCurrentValue(health.currentValue + healed)) {
            healed = 0;
          }
        }
      } catch {
        healed = 0;
      }

      lastCastByPlayer.set(player.id, currentTick);
      const chronicle = recordPlayerEvent(player, "soul_drain_cast");
      const mastery = grantsMastery
        ? recordSchoolMastery(player, "death_magic")
        : { ok: false, error: "mastery_target_ineligible" };
      return {
        ok: true,
        damage: config.damage,
        healed,
        targetId: selection.target.id,
        chronicleRecorded: chronicle.ok,
        unlockedAchievements: chronicle.ok ? chronicle.unlockedAchievements : [],
        schoolMasteryRecorded: mastery.ok,
        schoolMasteryPoints: mastery.ok ? mastery.points : undefined,
      };
    },
  });
}
