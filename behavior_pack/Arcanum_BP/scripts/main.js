import { system } from "@minecraft/server";
import { PROJECT } from "./core/constants.js";
import { logger } from "./core/logger.js";
import { initializeSystems } from "./core/registry.js";

// The entry point is intentionally minimal until the core gameplay specifications are approved.
system.run(() => {
  logger.info("Script entry loaded; no gameplay systems are registered yet.", {
    project: PROJECT.name,
    target: PROJECT.targetMinecraftBedrock,
    scriptApi: PROJECT.scriptApiVersion,
  });
  initializeSystems({ system });
});
