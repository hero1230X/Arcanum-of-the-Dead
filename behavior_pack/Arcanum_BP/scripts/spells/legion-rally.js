import { adjustResource, getPlayerProgress } from "../core/economy.js";
import { createCooldownGate } from "../core/cooldown-gate.js";
import { isRegisteredArmyUnit } from "../core/army-registry.js";
import { isUndeadOwnedBy } from "../core/army-ownership.js";
import { recordSchoolMastery } from "../core/school-mastery.js";

export const LEGION_RALLY_CONFIG = Object.freeze({
  resource: "necrotic_energy",
  cost: 25,
  range: 12,
  durationTicks: 160,
  cooldownTicks: 600,
  effectIds: Object.freeze(["strength", "speed"]),
});

export function createLegionRallyService(config = LEGION_RALLY_CONFIG) {
  const cooldown = createCooldownGate(config.cooldownTicks);

  return Object.freeze({
    cast(world, player, currentTick) {
      if (!world || !player || typeof player.id !== "string" || player.isValid === false) {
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

      let candidates;
      try {
        candidates = player.dimension.getEntities({
          type: "arcanum:skeleton_warrior",
          location: player.location,
          maxDistance: config.range,
        });
      } catch {
        return { ok: false, error: "army_query_failed" };
      }
      if (!Array.isArray(candidates)) return { ok: false, error: "army_query_failed" };

      const owned = [];
      for (const unit of candidates) {
        if (!unit || unit.isValid === false || unit.typeId !== "arcanum:skeleton_warrior" ||
            !isUndeadOwnedBy(unit, player)) continue;
        const registered = isRegisteredArmyUnit(world, unit.id, player.id);
        if (!registered.ok) return registered;
        if (!registered.registered) continue;
        try {
          const health = unit.getComponent("minecraft:health");
          if (!health || !Number.isFinite(health.currentValue) || health.currentValue <= 0) continue;
        } catch {
          continue;
        }
        owned.push(unit);
      }
      if (owned.length === 0) return { ok: false, error: "no_owned_undead_in_range" };

      const payment = adjustResource(player, config.resource, config.cost, "spend");
      if (!payment.ok) return payment;

      let buffedCount = 0;
      let effectsApplied = 0;
      for (const unit of owned) {
        let unitEffects = 0;
        for (const effectId of config.effectIds) {
          try {
            unit.addEffect(effectId, config.durationTicks, {
              amplifier: 0,
              showParticles: true,
            });
            unitEffects += 1;
          } catch {
            // Count partial effects on other eligible units and never affect non-owned units.
          }
        }
        if (unitEffects > 0) buffedCount += 1;
        effectsApplied += unitEffects;
      }

      if (effectsApplied === 0) {
        const refund = adjustResource(player, config.resource, config.cost, "credit");
        return refund.ok
          ? { ok: false, error: "effect_application_failed" }
          : { ok: false, error: "energy_refund_failed" };
      }

      cooldown.commit(player.id, currentTick);
      const mastery = recordSchoolMastery(player, "dominion");
      return {
        ok: true,
        buffedCount,
        effectsApplied,
        durationTicks: config.durationTicks,
        energySpent: config.cost,
        masteryRecorded: mastery.ok,
        masteryPoints: mastery.ok ? mastery.points : undefined,
      };
    },
  });
}
