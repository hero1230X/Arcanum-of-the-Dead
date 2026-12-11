import { logger } from "../core/logger.js";
import { commandNearestSkeletonWarrior, recordUndeadDeath, summonSkeletonWarrior } from "../core/army-service.js";
import { registerSystem } from "../core/registry.js";

function notify(player, message) {
  try {
    player.sendMessage(message);
  } catch {
    // The player may disconnect between the item event and the message.
  }
}

function summonMessage(result) {
  switch (result.error) {
    case "army_capacity_reached":
      return "§cYour command limit is 3 undead. Use your Command Seal to direct your existing warriors.";
    case "army_registry_json_invalid":
    case "army_registry_storage_invalid":
    case "army_registry_version_unsupported":
    case "army_registry_record_invalid":
      return "§cYour army registry is invalid. No summon was created and saved data was left untouched.";
    case "summoner_invalid":
    case "summon_location_invalid":
      return "§cThe Bone Sigil could not find a safe summoning position.";
    default:
      return "§cThe Bone Sigil failed (" + String(result.error || "unknown_error") + ").";
  }
}

function commandMessage(result) {
  if (result.ok) {
    const labels = {
      follow: "Follow — your warrior will stay with you.",
      guard: "Guard — your warrior will hold this area and defend you.",
      assault: "Assault — your warrior will follow and engage nearby hostile monsters.",
    };
    return "§5Command received: §f" + labels[result.command];
  }
  switch (result.error) {
    case "army_no_vanguard_in_sight":
      return "§7No Skeleton Warrior is in sight within 10 blocks.";
    case "army_owner_mismatch":
      return "§cThat undead warrior does not belong to you.";
    case "army_unit_not_registered":
      return "§cThat warrior is not in the verified army registry.";
    case "army_registry_json_invalid":
    case "army_registry_storage_invalid":
    case "army_registry_version_unsupported":
      return "§cThe army registry could not be verified. The command was rejected.";
    default:
      return "§cCommand failed (" + String(result.error || "unknown_error") + ").";
  }
}

export function registerArmySystem(systemApi, world) {
  systemApi.beforeEvents.startup.subscribe((startupEvent) => {
    startupEvent.itemComponentRegistry.registerCustomComponent("arcanum:bone_sigil_summon", {
      onUse(event) {
        const result = summonSkeletonWarrior(world, event.source);
        if (result.ok) {
          notify(event.source, "§5A Skeleton Warrior rises to serve. §7Your active command count: " + result.ownedCount + "/3.");
        } else {
          notify(event.source, summonMessage(result));
        }
      },
    });

    startupEvent.itemComponentRegistry.registerCustomComponent("arcanum:command_seal_use", {
      onUse(event) {
        const result = commandNearestSkeletonWarrior(world, event.source);
        notify(event.source, commandMessage(result));
      },
    });
  });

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
