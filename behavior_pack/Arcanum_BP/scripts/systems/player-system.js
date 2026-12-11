import { ItemStack } from "@minecraft/server";
import { logger } from "../core/logger.js";
import { readProfile } from "../core/player-profile.js";
import { recoverPendingSoulEssenceRewards } from "../core/soul-essence-rewards.js";
import { registerSystem } from "../core/registry.js";

const GRIMOIRE_ISSUED_PROPERTY = "hero1230x_arcanum_of_the_dead:grimoire_issued";

function ensureGrimoire(player) {
  let issued = false;
  try {
    issued = player.getDynamicProperty(GRIMOIRE_ISSUED_PROPERTY) === true;
  } catch {
    return;
  }
  if (issued) return;
  try {
    const inventory = player.getComponent("minecraft:inventory")?.container;
    if (!inventory) return;
    for (let slot = 0; slot < inventory.size; slot += 1) {
      if (inventory.getItem(slot)?.typeId === "hero1230x_arcanum_of_the_dead:grimoire") {
        player.setDynamicProperty(GRIMOIRE_ISSUED_PROPERTY, true);
        return;
      }
    }
    const remainder = inventory.addItem(new ItemStack("hero1230x_arcanum_of_the_dead:grimoire", 1));
    if (!remainder) {
      player.setDynamicProperty(GRIMOIRE_ISSUED_PROPERTY, true);
      player.sendMessage("§5The Grimoire of the Grave has been placed in your inventory.");
    } else {
      player.sendMessage("§cYour inventory is full. Make space to receive the Grimoire of the Grave.");
    }
  } catch {
    // A full or unavailable inventory must not break profile loading.
  }
}

export function registerPlayerSystem() {
  registerSystem("player-profile", ({ world }) => {
    if (!world || !world.afterEvents || !world.afterEvents.playerSpawn) {
      throw new Error("Player spawn event is unavailable");
    }

    world.afterEvents.playerSpawn.subscribe((event) => {
      ensureGrimoire(event.player);
      const result = readProfile(event.player);
      if (!result.ok) {
        logger.error("Player profile could not be loaded; profile was left unchanged.", {
          reason: result.error,
        });
        try {
          event.player.sendMessage("§cArcanum: your necromancer profile could not be read. Your saved data was not overwritten.");
        } catch {
          // A player may leave between event delivery and notification.
        }
        return;
      }

      const recovery = recoverPendingSoulEssenceRewards(event.player);
      if (!recovery.ok) {
        logger.error("Pending Soul Essence rewards could not be recovered; pending records were preserved where possible.", {
          reason: recovery.error,
          cause: recovery.cause,
        });
      } else if (recovery.recovered > 0) {
        try {
          event.player.sendMessage("§5Recovered " + recovery.recovered + " pending Soul Essence reward(s).");
        } catch {
          // The idempotent profile credit is already committed.
        }
      }

      if (event.initialSpawn && result.created) {
        try {
          event.player.sendMessage("§5The veil stirs. Your path as a Necromancer begins.");
        } catch {
          // Profile persistence is already complete; notification failure is non-fatal.
        }
      }
    });
  });
}
