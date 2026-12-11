import { logger } from "../core/logger.js";
import { recordUndeadDeath } from "../core/army-service.js";
import { registerSystem } from "../core/registry.js";

export function registerArmySystem(_systemApi, world) {
  registerSystem("army-unit-death-cleanup", ({ world: activeWorld }) => {
    if (!activeWorld || !activeWorld.afterEvents || !activeWorld.afterEvents.entityDie) {
      throw new Error("Entity death event is unavailable for army cleanup");
    }
    activeWorld.afterEvents.entityDie.subscribe((event) => {
      const result = recordUndeadDeath(activeWorld, event.deadEntity);
      if (!result.ok) {
        logger.error("Undead death could not be removed from the persistent army registry.", {
          reason: result.error,
        });
      }
    });
  });
}
