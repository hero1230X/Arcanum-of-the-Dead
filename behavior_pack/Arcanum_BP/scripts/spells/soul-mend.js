import { adjustResource, getPlayerProgress } from "../core/economy.js";
import { createCooldownGate } from "../core/cooldown-gate.js";
import { recordSchoolMastery } from "../core/school-mastery.js";

export const SOUL_MEND_CONFIG = Object.freeze({
  resource: "necrotic_energy",
  cost: 18,
  healing: 4,
  cooldownTicks: 300,
});

export function createSoulMendService(config = SOUL_MEND_CONFIG) {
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
      if (progress.progress.necroticEnergy < config.cost) {
        return { ok: false, error: "insufficient_energy" };
      }

      let health;
      try { health = player.getComponent("minecraft:health"); }
      catch { return { ok: false, error: "health_query_failed" }; }
      if (!health || !Number.isFinite(health.currentValue) ||
          !Number.isFinite(health.effectiveMax) || typeof health.setCurrentValue !== "function") {
        return { ok: false, error: "health_unavailable" };
      }
      const healing = Math.min(config.healing, health.effectiveMax - health.currentValue);
      if (!Number.isFinite(healing) || healing <= 0) {
        return { ok: false, error: "already_at_full_health" };
      }

      const payment = adjustResource(player, config.resource, config.cost, "spend");
      if (!payment.ok) return payment;

      let healed;
      try {
        const accepted = health.setCurrentValue(health.currentValue + healing);
        if (!accepted) {
          const refund = adjustResource(player, config.resource, config.cost, "credit");
          return refund.ok
            ? { ok: false, error: "healing_rejected" }
            : { ok: false, error: "energy_refund_failed" };
        }
        healed = healing;
      } catch {
        // The API may have applied the health change before throwing; do not risk a free cast.
        return { ok: false, error: "healing_execution_failed", energySpent: true };
      }

      cooldown.commit(player.id, currentTick);
      const mastery = recordSchoolMastery(player, "soulcraft");
      return {
        ok: true,
        healed,
        energySpent: config.cost,
        masteryRecorded: mastery.ok,
        masteryPoints: mastery.ok ? mastery.points : undefined,
      };
    },
  });
}
