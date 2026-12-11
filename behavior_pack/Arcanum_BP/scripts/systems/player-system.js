import { logger } from "../core/logger.js";
import { readProfile } from "../core/player-profile.js";
import { registerSystem } from "../core/registry.js";

export function registerPlayerSystem() {
  registerSystem("player-profile", ({ world }) => {
    if (!world || !world.afterEvents || !world.afterEvents.playerSpawn) {
      throw new Error("Player spawn event is unavailable");
    }

    world.afterEvents.playerSpawn.subscribe((event) => {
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
