import { adjustResource, getPlayerProgress } from "../core/economy.js";
import { createCooldownGate } from "../core/cooldown-gate.js";
import { recordSchoolMastery } from "../core/school-mastery.js";
import { selectHostileTarget } from "./hostile-target.js";

export const WITHERING_HEX_CONFIG = Object.freeze({
  resource: "necrotic_energy",
  cost: 18,
  range: 12,
  durationTicks: 120,
  cooldownTicks: 320,
});

export function createWitheringHexService(config = WITHERING_HEX_CONFIG) {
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

      const selection = selectHostileTarget(player, config.range);
      if (!selection.ok) return selection;

      const payment = adjustResource(player, config.resource, config.cost, "spend");
      if (!payment.ok) return payment;

      const effectsApplied = [];
      try {
        selection.target.addEffect("weakness", config.durationTicks, {
          amplifier: 0,
          showParticles: true,
        });
        effectsApplied.push("weakness");
      } catch {
        // The second debuff may still be applicable; report partial success rather than duplicate cost.
      }
      try {
        selection.target.addEffect("slowness", config.durationTicks, {
          amplifier: 0,
          showParticles: true,
        });
        effectsApplied.push("slowness");
      } catch {
        // Keep an already-applied weakness effect and do not refund a partially completed curse.
      }

      if (effectsApplied.length === 0) {
        const refund = adjustResource(player, config.resource, config.cost, "credit");
        return refund.ok
          ? { ok: false, error: "effect_application_failed" }
          : { ok: false, error: "energy_refund_failed" };
      }

      cooldown.commit(player.id, currentTick);
      const mastery = recordSchoolMastery(player, "curses");
      return {
        ok: true,
        targetId: selection.target.id,
        effectsApplied,
        durationTicks: config.durationTicks,
        energySpent: config.cost,
        masteryRecorded: mastery.ok,
        masteryPoints: mastery.ok ? mastery.points : undefined,
      };
    },
  });
}
