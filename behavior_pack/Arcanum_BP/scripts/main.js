import { system, world } from "@minecraft/server";
import { PROJECT } from "./core/constants.js";
import { logger } from "./core/logger.js";
import { initializeSystems } from "./core/registry.js";
import { registerPlayerSystem } from "./systems/player-system.js";
import { registerMagicSystem } from "./systems/magic-system.js";
import { registerArmySystem } from "./systems/army-system.js";
import { registerGrimoireSystem } from "./systems/grimoire-system.js";
import { registerUndeadProgressionSystem } from "./systems/undead-progression-system.js";
import { registerUndeadLegionBonusSystem } from "./systems/undead-legion-bonus-system.js";
import { registerSoulEssenceSystem } from "./systems/soul-essence-system.js";

registerPlayerSystem();
registerMagicSystem(system, world);
registerArmySystem(system, world);
registerGrimoireSystem(system, world);
registerUndeadProgressionSystem(system, world);
registerUndeadLegionBonusSystem(system, world);
registerSoulEssenceSystem(system, world);

system.run(() => {
  logger.info("Script entry loaded; player profile persistence is active.", {
    project: PROJECT.name,
    target: PROJECT.targetMinecraftBedrock,
    scriptApi: PROJECT.scriptApiVersion,
  });
  initializeSystems({ system, world });
});
