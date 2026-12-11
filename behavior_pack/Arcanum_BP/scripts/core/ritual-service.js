import { adjustResource, getPlayerProgress } from "./economy.js";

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

const RITUAL_STATE_PROPERTY = "arcanum:ritual_state";
const RITUAL_STATE_SCHEMA_VERSION = 1;
const RITUAL_IDS = Object.keys(RITUALS);

export function createDefaultRitualState() {
  return {
    schemaVersion: RITUAL_STATE_SCHEMA_VERSION,
    cooldowns: { soul_convergence: 0, crypt_ward: 0 },
  };
}

export function validateRitualState(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).sort().join(",") !== "cooldowns,schemaVersion" ||
      value.schemaVersion !== RITUAL_STATE_SCHEMA_VERSION ||
      !value.cooldowns || typeof value.cooldowns !== "object" || Array.isArray(value.cooldowns) ||
      Object.keys(value.cooldowns).sort().join(",") !== [...RITUAL_IDS].sort().join(",")) {
    return { ok: false, error: "ritual_state_invalid" };
  }
  for (const ritualId of RITUAL_IDS) {
    const expiry = value.cooldowns[ritualId];
    if (!Number.isSafeInteger(expiry) || expiry < 0) {
      return { ok: false, error: "ritual_state_invalid" };
    }
  }
  return { ok: true };
}

export function readRitualState(player) {
  let stored;
  try { stored = player.getDynamicProperty(RITUAL_STATE_PROPERTY); }
  catch { return { ok: false, error: "ritual_state_read_failed" }; }
  if (stored === undefined) return { ok: true, state: createDefaultRitualState(), created: true };
  if (typeof stored !== "string" || stored.length > 512) return { ok: false, error: "ritual_state_storage_invalid" };
  let parsed;
  try { parsed = JSON.parse(stored); }
  catch { return { ok: false, error: "ritual_state_json_invalid" }; }
  const valid = validateRitualState(parsed);
  return valid.ok ? { ok: true, state: parsed, created: false } : valid;
}

export function writeRitualState(player, state) {
  const valid = validateRitualState(state);
  if (!valid.ok) return valid;
  try {
    const serialized = JSON.stringify(state);
    if (serialized.length > 512) return { ok: false, error: "ritual_state_size_invalid" };
    player.setDynamicProperty(RITUAL_STATE_PROPERTY, serialized);
  } catch {
    return { ok: false, error: "ritual_state_write_failed" };
  }
  return { ok: true };
}

function reserveRitualCooldown(player, ritualId, currentTick) {
  const loaded = readRitualState(player);
  if (!loaded.ok) return loaded;
  const previous = loaded.state;
  if (previous.cooldowns[ritualId] > currentTick) return { ok: false, error: "ritual_cooldown" };
  const next = {
    schemaVersion: RITUAL_STATE_SCHEMA_VERSION,
    cooldowns: { ...previous.cooldowns, [ritualId]: currentTick + RITUALS[ritualId].cooldownTicks },
  };
  const saved = writeRitualState(player, next);
  return saved.ok ? { ok: true, previous, next } : saved;
}

function rollbackRitualCooldown(player, previous) {
  return writeRitualState(player, previous);
}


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
  const state = readRitualState(player);
  if (!state.ok) return state;
  const cooldown = Number.isSafeInteger(currentTick) && currentTick >= 0
    ? state.state.cooldowns[ritualId] > currentTick
    : false;
  return {
    ok: true,
    ritual,
    ready: plan.ok && missingEnergyRoom === 0 && !cooldown,
    missingIngredients: plan.ok ? [] : [plan],
    energy: progress.progress.necroticEnergy,
    energyAfter: ritual.energyRestored ? progress.progress.necroticEnergy + ritual.energyRestored : null,
    cooldown,
    cooldownExpiresAt: state.state.cooldowns[ritualId],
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
  const cooldownState = readRitualState(player);
  if (!cooldownState.ok) return cooldownState;
  if (cooldownState.state.cooldowns[ritualId] > currentTick) return { ok: false, error: "ritual_cooldown" };

  const inventory = inventoryContainer(player);
  if (!inventory.ok) return inventory;
  const plan = planIngredients(inventory.container, ritual.ingredients);
  if (!plan.ok) return plan;
  const progress = getPlayerProgress(player);
  if (!progress.ok) return progress;
  if (ritual.energyRestored && progress.progress.necroticEnergy + ritual.energyRestored > 100) {
    return { ok: false, error: "ritual_energy_near_cap" };
  }

  const reserved = reserveRitualCooldown(player, ritualId, currentTick);
  if (!reserved.ok) return reserved;
  const consumed = consumeIngredients(inventory.container, plan.plan);
  if (!consumed.ok) {
    if (consumed.error === "ritual_inventory_commit_failed") {
      const cooldownRollback = rollbackRitualCooldown(player, reserved.previous);
      return cooldownRollback.ok ? consumed : { ok: false, error: "ritual_state_rollback_failed", cause: consumed.error };
    }
    return consumed;
  }

  if (ritual.energyRestored) {
    const credit = adjustResource(player, "necrotic_energy", ritual.energyRestored, "credit");
    if (!credit.ok) {
      const restored = restoreInventory(inventory.container, plan.plan);
      if (!restored) return { ok: false, error: "ritual_inventory_rollback_failed", cause: credit.error };
      const cooldownRollback = rollbackRitualCooldown(player, reserved.previous);
      return cooldownRollback.ok ? { ok: false, error: credit.error }
        : { ok: false, error: "ritual_state_rollback_failed", cause: credit.error };
    }
  } else {
    try {
      const accepted = player.addEffect(ritual.effect, ritual.effectDurationTicks, {
        amplifier: ritual.effectAmplifier,
        showParticles: true,
      });
      if (accepted === false) {
        const restored = restoreInventory(inventory.container, plan.plan);
        if (!restored) return { ok: false, error: "ritual_inventory_rollback_failed" };
        const cooldownRollback = rollbackRitualCooldown(player, reserved.previous);
        return cooldownRollback.ok ? { ok: false, error: "ritual_effect_rejected" }
          : { ok: false, error: "ritual_state_rollback_failed", cause: "ritual_effect_rejected" };
      }
    } catch {
      return { ok: false, error: "ritual_effect_ambiguous", ingredientsSpent: true, cooldownPersisted: true };
    }
  }
  return {
    ok: true,
    ritualId,
    ritualName: ritual.name,
    ingredientsConsumed: Object.entries(ritual.ingredients).map(([typeId, amount]) => ({ typeId, amount })),
    energyRestored: ritual.energyRestored || 0,
    effectApplied: ritual.effect || null,
    cooldownPersisted: true,
  };
}
