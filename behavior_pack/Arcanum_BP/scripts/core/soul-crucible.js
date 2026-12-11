import { adjustResource, getPlayerProgress } from "./economy.js";
import { createCooldownGate } from "./cooldown-gate.js";
import { isUndeadOwnedBy } from "./army-ownership.js";
import { readArmyRegistry } from "./army-registry.js";
import { recordSchoolMastery } from "./school-mastery.js";

export const SOUL_CRUCIBLE_RANGE = 12;
export const SOUL_CRUCIBLE_COOLDOWN_TICKS = 100;

export const SOUL_CRUCIBLE_RITES = Object.freeze({
  legion_mending: Object.freeze({
    id: "legion_mending",
    name: "Legion Mending",
    catalyst: "minecraft:bone",
    energyCost: 15,
    healing: 12,
    school: "necromancy",
  }),
  graveguard_ward: Object.freeze({
    id: "graveguard_ward",
    name: "Graveguard Ward",
    catalyst: "minecraft:amethyst_shard",
    energyCost: 20,
    durationTicks: 600,
    school: "dominion",
  }),
});

function isValidPlayer(player) {
  return Boolean(player && typeof player.id === "string" &&
    player.typeId === "minecraft:player" && player.isValid !== false &&
    player.dimension && player.location);
}

function getEligibleWarriors(world, player, requireMissingHealth) {
  if (!isValidPlayer(player)) return { ok: false, error: "ritual_player_invalid" };
  const registry = readArmyRegistry(world);
  if (!registry.ok) return registry;
  const registeredIds = new Set(
    registry.registry.units
      .filter((entry) => entry.ownerId === player.id)
      .map((entry) => entry.entityId)
  );
  if (registeredIds.size === 0) return { ok: true, units: [] };

  let entities;
  try {
    entities = player.dimension.getEntities({
      type: "arcanum:skeleton_warrior",
      location: player.location,
      maxDistance: SOUL_CRUCIBLE_RANGE,
    });
  } catch {
    return { ok: false, error: "ritual_target_query_failed" };
  }
  if (!Array.isArray(entities)) return { ok: false, error: "ritual_target_query_failed" };

  const units = [];
  for (const unit of entities) {
    if (!unit || unit.isValid === false || !registeredIds.has(unit.id) ||
        !isUndeadOwnedBy(unit, player)) continue;
    try {
      const health = unit.getComponent("minecraft:health");
      if (!health || !Number.isFinite(health.currentValue) ||
          !Number.isFinite(health.effectiveMax) || health.currentValue <= 0) continue;
      if (requireMissingHealth && health.currentValue >= health.effectiveMax) continue;
      units.push(unit);
    } catch {
      // A unit that becomes invalid during inspection is not a ritual target.
    }
  }
  return { ok: true, units };
}

function getInventoryContainer(player) {
  try {
    const inventory = player.getComponent("minecraft:inventory");
    const container = inventory && inventory.container;
    return container && Number.isSafeInteger(container.size) ? { ok: true, container } : {
      ok: false,
      error: "ritual_inventory_unavailable",
    };
  } catch {
    return { ok: false, error: "ritual_inventory_unavailable" };
  }
}

function findCatalyst(container, itemId) {
  try {
    for (let slot = 0; slot < container.size; slot += 1) {
      const stack = container.getItem(slot);
      if (stack && stack.typeId === itemId &&
          Number.isSafeInteger(stack.amount) && stack.amount > 0) {
        return { ok: true, slot, stack, amount: stack.amount };
      }
    }
  } catch {
    return { ok: false, error: "ritual_inventory_read_failed" };
  }
  return { ok: false, error: "ritual_catalyst_missing" };
}

function readSlot(container, slot) {
  try { return container.getItem(slot); }
  catch { return undefined; }
}

function consumeCatalyst(container, catalyst) {
  const current = readSlot(container, catalyst.slot);
  if (!current || current.typeId !== catalyst.stack.typeId ||
      current.amount !== catalyst.amount) {
    return { ok: false, error: "ritual_inventory_changed", safeToRefundEnergy: true };
  }

  try {
    if (catalyst.amount === 1) {
      container.setItem(catalyst.slot, undefined);
    } else {
      current.amount = catalyst.amount - 1;
      container.setItem(catalyst.slot, current);
    }
  } catch {
    const afterError = readSlot(container, catalyst.slot);
    const consumed = catalyst.amount === 1
      ? !afterError
      : Boolean(afterError && afterError.typeId === catalyst.stack.typeId &&
        afterError.amount === catalyst.amount - 1);
    if (!consumed) {
      const unchanged = catalyst.amount === 1
        ? Boolean(afterError && afterError.typeId === catalyst.stack.typeId &&
          afterError.amount === catalyst.amount)
        : Boolean(afterError && afterError.typeId === catalyst.stack.typeId &&
          afterError.amount === catalyst.amount);
      return {
        ok: false,
        error: unchanged ? "ritual_catalyst_consume_failed" : "ritual_catalyst_state_ambiguous",
        safeToRefundEnergy: unchanged,
      };
    }
  }

  const after = readSlot(container, catalyst.slot);
  const consumed = catalyst.amount === 1
    ? !after
    : Boolean(after && after.typeId === catalyst.stack.typeId &&
      after.amount === catalyst.amount - 1);
  return consumed
    ? { ok: true, snapshot: catalyst }
    : { ok: false, error: "ritual_catalyst_state_ambiguous", safeToRefundEnergy: false };
}

function restoreCatalyst(container, snapshot) {
  try {
    const current = container.getItem(snapshot.slot);
    if (snapshot.amount === 1 && current) return false;
    if (snapshot.amount > 1 &&
        (!current || current.typeId !== snapshot.stack.typeId ||
          current.amount !== snapshot.amount - 1)) return false;
    snapshot.stack.amount = snapshot.amount;
    container.setItem(snapshot.slot, snapshot.stack);
    const restored = container.getItem(snapshot.slot);
    return Boolean(restored && restored.typeId === snapshot.stack.typeId &&
      restored.amount === snapshot.amount);
  } catch {
    return false;
  }
}

function spendEnergy(player, cost) {
  const payment = adjustResource(player, "necrotic_energy", cost, "spend");
  return payment.ok ? { ok: true } : {
    ok: false,
    error: payment.error === "insufficient_resource" ? "ritual_insufficient_energy" : payment.error,
  };
}

function refundEnergy(player, cost) {
  return adjustResource(player, "necrotic_energy", cost, "credit").ok;
}

function applyMending(units, healing) {
  let healedCount = 0;
  let totalHealed = 0;
  for (const unit of units) {
    try {
      const health = unit.getComponent("minecraft:health");
      if (!health || !Number.isFinite(health.currentValue) ||
          !Number.isFinite(health.effectiveMax) || typeof health.setCurrentValue !== "function") continue;
      const before = health.currentValue;
      const after = Math.min(health.effectiveMax, before + healing);
      if (after <= before) continue;
      const accepted = health.setCurrentValue(after);
      if (accepted === true || health.currentValue > before) {
        healedCount += 1;
        totalHealed += Math.max(0, health.currentValue - before);
      }
    } catch {
      // Continue through the remaining registered allies.
    }
  }
  return { affectedCount: healedCount, totalHealed };
}

function applyWard(units, durationTicks) {
  let affectedCount = 0;
  for (const unit of units) {
    try {
      unit.addEffect("resistance", durationTicks, {
        amplifier: 0,
        showParticles: true,
      });
      // The stable API returns undefined when an effect was successfully applied.
      affectedCount += 1;
    } catch {
      // A partial rite remains valid if at least one eligible ally receives the ward.
    }
  }
  return { affectedCount };
}

export function createSoulCrucibleService() {
  const cooldown = createCooldownGate(SOUL_CRUCIBLE_COOLDOWN_TICKS);

  return Object.freeze({
    inspect(world, player) {
      const loaded = getEligibleWarriors(world, player, false);
      if (!loaded.ok) return loaded;
      const injured = getEligibleWarriors(world, player, true);
      if (!injured.ok) return injured;
      const progress = getPlayerProgress(player);
      if (!progress.ok) return progress;
      return {
        ok: true,
        livingWarriors: loaded.units.length,
        injuredWarriors: injured.units.length,
        necroticEnergy: progress.progress.necroticEnergy,
      };
    },

    perform(world, player, riteId, currentTick) {
      if (!isValidPlayer(player)) return { ok: false, error: "ritual_player_invalid" };
      if (!Number.isSafeInteger(currentTick) || currentTick < 0) {
        return { ok: false, error: "ritual_tick_invalid" };
      }
      const rite = SOUL_CRUCIBLE_RITES[riteId];
      if (!rite) return { ok: false, error: "ritual_unknown" };
      if (cooldown.isCoolingDown(player.id, currentTick)) {
        return { ok: false, error: "ritual_cooldown" };
      }

      const requireMissingHealth = riteId === "legion_mending";
      const targets = getEligibleWarriors(world, player, requireMissingHealth);
      if (!targets.ok) return targets;
      if (targets.units.length === 0) {
        return {
          ok: false,
          error: riteId === "legion_mending"
            ? "ritual_no_injured_registered_warriors"
            : "ritual_no_registered_warriors",
        };
      }

      const progress = getPlayerProgress(player);
      if (!progress.ok) return progress;
      if (progress.progress.necroticEnergy < rite.energyCost) {
        return { ok: false, error: "ritual_insufficient_energy" };
      }

      const inventory = getInventoryContainer(player);
      if (!inventory.ok) return inventory;
      const catalyst = findCatalyst(inventory.container, rite.catalyst);
      if (!catalyst.ok) return catalyst;

      const payment = spendEnergy(player, rite.energyCost);
      if (!payment.ok) return payment;

      const consumed = consumeCatalyst(inventory.container, catalyst);
      if (!consumed.ok) {
        const energyRefunded = consumed.safeToRefundEnergy
          ? refundEnergy(player, rite.energyCost)
          : false;
        return {
          ok: false,
          error: consumed.error,
          energyRefunded,
        };
      }

      const outcome = riteId === "legion_mending"
        ? applyMending(targets.units, rite.healing)
        : applyWard(targets.units, rite.durationTicks);

      if (outcome.affectedCount === 0) {
        const catalystRestored = restoreCatalyst(inventory.container, consumed.snapshot);
        const energyRefunded = refundEnergy(player, rite.energyCost);
        return {
          ok: false,
          error: catalystRestored && energyRefunded
            ? "ritual_effects_rejected"
            : "ritual_rollback_failed",
          catalystRestored,
          energyRefunded,
        };
      }

      cooldown.commit(player.id, currentTick);
      const mastery = recordSchoolMastery(player, rite.school);
      return {
        ok: true,
        riteId,
        affectedCount: outcome.affectedCount,
        totalHealed: outcome.totalHealed || 0,
        energySpent: rite.energyCost,
        catalyst: rite.catalyst,
        masteryRecorded: mastery.ok,
        masteryPoints: mastery.ok ? mastery.points : undefined,
      };
    },
  });
}
