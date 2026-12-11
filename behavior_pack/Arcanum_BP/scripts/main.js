import { system, world } from "@minecraft/server";
import { PROJECT } from "./core/constants.js";
import { logger } from "./core/logger.js";
import { initializeSystems } from "./core/registry.js";
import { registerPlayerSystem } from "./systems/player-system.js";
import { registerMagicSystem } from "./systems/magic-system.js";

registerPlayerSystem();
registerMagicSystem(system);

system.run(() => {
  logger.info("Script entry loaded; player profile persistence is active.", {
    project: PROJECT.name,
    target: PROJECT.targetMinecraftBedrock,
    scriptApi: PROJECT.scriptApiVersion,
  });
  initializeSystems({ system, world });
});
