import { adjustResource, getPlayerProgress, RESOURCE_CAPS } from "../core/economy.js";
import { registerSystem } from "../core/registry.js";
import { createSoulDrainService, SOUL_DRAIN_CONFIG } from "../spells/soul-drain.js";

export const MAGIC_REGENERATION = Object.freeze({
  intervalTicks: 40,
  amount: 2,
  resourceCap: RESOURCE_CAPS.necrotic_energy,
});

export function regenerateNecroticEnergy(player) {
  const progress = getPlayerProgress(player);
  if (!progress.ok) return progress;
  if (progress.progress.necroticEnergy >= MAGIC_REGENERATION.resourceCap) {
    return { ok: false, error: "resource_at_cap" };
  }
  return adjustResource(
    player,
    "necrotic_energy",
    MAGIC_REGENERATION.amount,
    "credit",
  );
}

function notify(player, result) {
  if (!result || result.error === "cooldown") return;
  let message;
  switch (result.error) {
    case "insufficient_energy":
      message = "§cNot enough Necrotic Energy. Soul Drain costs " + SOUL_DRAIN_CONFIG.cost + ".";
      break;
    case "no_valid_target":
      message = "§7Soul Drain found no valid living target in your line of sight.";
      break;
    case "target_immune":
      message = "§7The target resisted Soul Drain. No energy was spent.";
      break;
    case "target_immune_refund_failed":
      message = "§cThe target resisted the spell and the energy refund failed. Report this issue.";
      break;
    case "damage_execution_failed":
      message = "§cSoul Drain failed during damage resolution. Energy was retained as spent to prevent duplication.";
      break;
    case "target_query_failed":
      message = "§cSoul Drain could not safely inspect your target.";
      break;
    case "caster_invalid":
    case "tick_invalid":
      return;
    default:
      if (result.ok) {
        message = "§5Soul Drain §7— dealt " + result.damage + " damage and restored " + result.healed + " health.";
      } else {
        message = "§cSoul Drain could not be cast (" + String(result.error || "unknown_error") + ").";
      }
  }
  try {
    player.sendMessage(message);
  } catch {
    // The player may disconnect between item use and notification.
  }
}

export function registerMagicSystem(systemApi) {
  const soulDrain = createSoulDrainService();

  systemApi.beforeEvents.startup.subscribe((startupEvent) => {
    startupEvent.itemComponentRegistry.registerCustomComponent("arcanum:soul_focus_use", {
      onUse(event) {
        const result = soulDrain.cast(event.source, systemApi.currentTick);
        notify(event.source, result);
      },
    });
  });

  registerSystem("magic-resource-regeneration", ({ world, system }) => {
    if (!world || typeof world.getAllPlayers !== "function" ||
        !system || typeof system.runInterval !== "function") {
      throw new Error("Magic regeneration dependencies are unavailable");
    }

    system.runInterval(() => {
      let players;
      try {
        players = world.getAllPlayers();
      } catch {
        return;
      }
      if (!Array.isArray(players)) return;

      for (const player of players) {
        regenerateNecroticEnergy(player);
      }
    }, MAGIC_REGENERATION.intervalTicks);
  });
}
