import { adjustResource, getPlayerProgress } from "../core/economy.js";
import { createCooldownGate } from "../core/cooldown-gate.js";
import { recordSchoolMastery } from "../core/school-mastery.js";
import { selectHostileTarget } from "./hostile-target.js";

export const SANGUINE_BOLT_CONFIG = Object.freeze({
  resource: "necrotic_energy",
  energyCost: 10,
  healthCost: 3,
  minimumRemainingHealth: 4,
  range: 12,
  damage: 8,
  cooldownTicks: 240,
});

function refundCosts(player, originalHealth, config) {
  let healthRefunded = false;
  try {
    const health = player.getComponent("minecraft:health");
    healthRefunded = Boolean(health && health.setCurrentValue(originalHealth));
  } catch {
    healthRefunded = false;
  }
  const energyRefund = adjustResource(player, config.resource, config.energyCost, "credit");
  return { ok: healthRefunded && energyRefund.ok, healthRefunded, energyRefunded: energyRefund.ok };
}

export function createSanguineBoltService(config = SANGUINE_BOLT_CONFIG) {
  const cooldown = createCooldownGate(config.cooldownTicks);

  return Object.freeze({
    cast(player, currentTick) {
      if (!player || typeof player.id !== "string" || player.isValid === false) {
        return { ok: false, error: "caster_invalid" };
      }
      if (!Number.isSafeInteger(currentTick) || currentTick < 0) {
        return { ok: false, error: "tick_invalid" };
      }
      if (cooldown.isCoolingDown(player.id, currentTick)) {
        return { ok: false, error: "cooldown" };
      }

      const progress = getPlayerProgress(player);
      if (!progress.ok) return progress;
      if (progress.progress.necroticEnergy < config.energyCost) {
        return { ok: false, error: "insufficient_energy" };
      }

      let casterHealth;
      let originalHealth;
      try {
        casterHealth = player.getComponent("minecraft:health");
        if (!casterHealth || !Number.isFinite(casterHealth.currentValue) ||
            typeof casterHealth.setCurrentValue !== "function") {
          return { ok: false, error: "health_unavailable" };
        }
        originalHealth = casterHealth.currentValue;
      } catch {
        return { ok: false, error: "health_query_failed" };
      }
      if (originalHealth - config.healthCost < config.minimumRemainingHealth) {
        return { ok: false, error: "insufficient_health" };
      }

      const selection = selectHostileTarget(player, config.range);
      if (!selection.ok) return selection;

      const payment = adjustResource(player, config.resource, config.energyCost, "spend");
      if (!payment.ok) return payment;

      let sacrificed;
      try {
        sacrificed = casterHealth.setCurrentValue(originalHealth - config.healthCost);
      } catch {
        cooldown.commit(player.id, currentTick);
        return { ok: false, error: "health_payment_ambiguous", energySpent: true };
      }
      if (sacrificed !== true) {
        const refund = adjustResource(player, config.resource, config.energyCost, "credit");
        return refund.ok
          ? { ok: false, error: "health_payment_rejected" }
          : { ok: false, error: "energy_refund_failed" };
      }

      let damaged = false;
      try {
        damaged = selection.target.applyDamage(config.damage, {
          cause: "magic",
          damagingEntity: player,
        });
      } catch {
        cooldown.commit(player.id, currentTick);
        return {
          ok: false,
          error: "damage_execution_failed",
          energySpent: true,
          healthSacrificed: config.healthCost,
        };
      }

      if (!damaged) {
        const refund = refundCosts(player, originalHealth, config);
        return refund.ok
          ? { ok: false, error: "target_immune" }
          : { ok: false, error: "cost_refund_failed" };
      }

      cooldown.commit(player.id, currentTick);
      const mastery = recordSchoolMastery(player, "blood_magic");
      return {
        ok: true,
        damage: config.damage,
        healthSacrificed: config.healthCost,
        energySpent: config.energyCost,
        targetId: selection.target.id,
        masteryRecorded: mastery.ok,
        masteryPoints: mastery.ok ? mastery.points : undefined,
      };
    },
  });
}
