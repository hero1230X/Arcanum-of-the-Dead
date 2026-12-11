import { adjustResource, getPlayerProgress } from "./economy.js";
import { createCooldownGate } from "./cooldown-gate.js";

export const RITUAL_TABLE_ID = "minecraft:enchanting_table";
export const RITUALS = Object.freeze({
  soul_convergence: Object.freeze({
    id: "soul_convergence",
    name: "Soul Convergence",
    description: "Concentrate rare catalysts into a reserve of Necrotic Energy.",
    ingredients: Object.freeze({ "minecraft:ghast_tear": 1, "minecraft:amethyst_shard": 2, "minecraft:bone": 4 }),
    energyRestored: 30,
    cooldownTicks: 600,
  }),
  crypt_ward: Object.freeze({
    id: "crypt_ward",
    name: "Crypt Ward",
    description: "Raise a temporary ward of resistance around the ritualist.",
    ingredients: Object.freeze({ "minecraft:soul_sand": 2, "minecraft:glowstone_dust": 1, "minecraft:iron_ingot": 1 }),
    effect: "resistance",
    effectDurationTicks: 600,
    effectAmplifier: 0,
    cooldownTicks: 1200,
  }),
});

const cooldowns = new Map(Object.values(RITUALS).map((ritual) => [
  ritual.id,
  createCooldownGate(ritual.cooldownTicks),
]));

export function isNearRitualTable(player, radius = 4) {
  if (!player || player.isValid === false || !player.dimension || !player.location ||
      !["x", "y", "z"].every((key) => Number.isFinite(player.location[key])) ||
      !Number.isInteger(radius) || radius < 1 || radius > 8) return false;
  const origin = {
    x: Math.floor(player.location.x),
    y: Math.floor(player.location.y),
    z: Math.floor(player.location.z),
  };
  for (let y = -1; y <= 1; y += 1) {
    for (let x = -radius; x <= radius; x += 1) {
      for (let z = -radius; z <= radius; z += 1) {
        if (x * x + z * z > radius * radius) continue;
        try {
          const block = player.dimension.getBlock({ x: origin.x + x, y: origin.y + y, z: origin.z + z });
          if (block?.typeId === RITUAL_TABLE_ID) return true;
        } catch {
          return false;
        }
      }
    }
  }
  return false;
}

function inventoryContainer(player) {
  try {
    const container = player.getComponent("minecraft:inventory")?.container;
    return container && Number.isInteger(container.size) &&
      typeof container.getItem === "function" && typeof container.setItem === "function"
      ? { ok: true, container }
      : { ok: false, error: "ritual_inventory_unavailable" };
  } catch {
    return { ok: false, error: "ritual_inventory_unavailable" };
  }
}

function planIngredients(container, ingredients) {
  const plan = [];
  for (const [typeId, required] of Object.entries(ingredients)) {
    let remaining = required;
    for (let slot = 0; slot < container.size && remaining > 0; slot += 1) {
      let stack;
      try { stack = container.getItem(slot); }
      catch { return { ok: false, error: "ritual_inventory_read_failed" }; }
      if (!stack || stack.typeId !== typeId || !Number.isInteger(stack.amount) || stack.amount <= 0) continue;
      const amount = Math.min(remaining, stack.amount);
      if (typeof stack.clone !== "function") return { ok: false, error: "ritual_inventory_clone_unavailable" };
      plan.push({ slot, stack, snapshot: stack.clone(), amount });
      remaining -= amount;
    }
    if (remaining > 0) return { ok: false, error: "ritual_ingredients_missing", typeId, remaining };
  }
  return { ok: true, plan };
}

function restoreInventory(container, plan) {
  let restored = true;
  for (const entry of plan) {
    try { container.setItem(entry.slot, entry.snapshot); }
    catch { restored = false; }
  }
  return restored;
}

function consumeIngredients(container, plan) {
  const applied = [];
  try {
    for (const entry of plan) {
      applied.push(entry);
      const remaining = entry.stack.amount - entry.amount;
      if (remaining < 0) throw new Error("inventory_changed");
      if (remaining === 0) container.setItem(entry.slot, undefined);
      else {
        entry.stack.amount = remaining;
        container.setItem(entry.slot, entry.stack);
      }
    }
    return { ok: true };
  } catch {
    return restoreInventory(container, applied)
      ? { ok: false, error: "ritual_inventory_commit_failed" }
      : { ok: false, error: "ritual_inventory_rollback_failed" };
  }
}

export function getRitualReadiness(player, ritualId, currentTick = -1) {
  const ritual = RITUALS[ritualId];
  if (!ritual) return { ok: false, error: "ritual_unknown" };
  if (!isNearRitualTable(player)) return { ok: false, error: "ritual_table_required" };
  const inventory = inventoryContainer(player);
  if (!inventory.ok) return inventory;
  const plan = planIngredients(inventory.container, ritual.ingredients);
  const progress = getPlayerProgress(player);
  if (!progress.ok) return progress;
  const missingEnergyRoom = ritual.energyRestored
    ? Math.max(0, progress.progress.necroticEnergy + ritual.energyRestored - 100)
    : 0;
  const cooldown = Number.isSafeInteger(currentTick) && currentTick >= 0
    ? cooldowns.get(ritualId).isCoolingDown(player.id, currentTick)
    : false;
  return {
    ok: true,
    ritual,
    ready: plan.ok && missingEnergyRoom === 0 && !cooldown,
    missingIngredients: plan.ok ? [] : [plan],
    energy: progress.progress.necroticEnergy,
    energyAfter: ritual.energyRestored ? progress.progress.necroticEnergy + ritual.energyRestored : null,
    cooldown,
  };
}

export function performRitual(player, ritualId, currentTick) {
  const ritual = RITUALS[ritualId];
  if (!ritual) return { ok: false, error: "ritual_unknown" };
  if (!player || typeof player.id !== "string" || player.isValid === false) {
    return { ok: false, error: "ritual_caster_invalid" };
  }
  if (!Number.isSafeInteger(currentTick) || currentTick < 0) return { ok: false, error: "ritual_tick_invalid" };
  if (!isNearRitualTable(player)) return { ok: false, error: "ritual_table_required" };
  const cooldown = cooldowns.get(ritualId);
  if (cooldown.isCoolingDown(player.id, currentTick)) return { ok: false, error: "ritual_cooldown" };

  const inventory = inventoryContainer(player);
  if (!inventory.ok) return inventory;
  const plan = planIngredients(inventory.container, ritual.ingredients);
  if (!plan.ok) return plan;
  const progress = getPlayerProgress(player);
  if (!progress.ok) return progress;
  if (ritual.energyRestored && progress.progress.necroticEnergy + ritual.energyRestored > 100) {
    return { ok: false, error: "ritual_energy_near_cap" };
  }

  const consumed = consumeIngredients(inventory.container, plan.plan);
  if (!consumed.ok) return consumed;

  if (ritual.energyRestored) {
    const credit = adjustResource(player, "necrotic_energy", ritual.energyRestored, "credit");
    if (!credit.ok) {
      const restored = restoreInventory(inventory.container, plan.plan);
      return restored
        ? { ok: false, error: credit.error }
        : { ok: false, error: "ritual_inventory_rollback_failed", cause: credit.error };
    }
  } else {
    try {
      const accepted = player.addEffect(ritual.effect, ritual.effectDurationTicks, {
        amplifier: ritual.effectAmplifier,
        showParticles: true,
      });
      if (accepted === false) {
        const restored = restoreInventory(inventory.container, plan.plan);
        return restored
          ? { ok: false, error: "ritual_effect_rejected" }
          : { ok: false, error: "ritual_inventory_rollback_failed" };
      }
    } catch {
      return { ok: false, error: "ritual_effect_ambiguous", ingredientsSpent: true };
    }
  }

  cooldown.commit(player.id, currentTick);
  return {
    ok: true,
    ritualId,
    ritualName: ritual.name,
    ingredientsConsumed: Object.entries(ritual.ingredients).map(([typeId, amount]) => ({ typeId, amount })),
    energyRestored: ritual.energyRestored || 0,
    effectApplied: ritual.effect || null,
  };
}
