import { ActionFormData } from "@minecraft/server-ui";
import { countOwnedUndead } from "../core/army-registry.js";
import { commandNearestSkeletonWarrior, summonSkeletonWarrior } from "../core/army-service.js";

function notify(player, message) {
  try {
    player.sendMessage(message);
  } catch {
    // A disconnected player cannot receive UI feedback.
  }
}

function isUsablePlayer(player) {
  return Boolean(player && player.typeId === "minecraft:player" && player.isValid !== false);
}

async function showMain(player, world) {
  if (!isUsablePlayer(player)) return;
  const form = new ActionFormData()
    .title("Grimoire of the Grave")
    .body("Forbidden knowledge is divided into two disciplines. Study the dead, perform rites, and command the legion.")
    .button("Raise and Evolve Legion")
    .button("Rituals, Schools & Spells");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection === undefined) return;
    if (response.selection === 0) await showLegion(player, world);
    if (response.selection === 1) await showRituals(player, world);
  } catch {
    notify(player, "§7The Grimoire cannot open while another screen is active. Try again.");
  }
}

async function showLegion(player, world) {
  if (!isUsablePlayer(player)) return;
  const owned = countOwnedUndead(world, player.id);
  const countText = owned.ok ? owned.count + "/3" : "unavailable";
  const form = new ActionFormData()
    .title("Raise and Evolve Legion")
    .body("Active command capacity: " + countText + "\n\nUnlocked recruit: Skeleton Warrior (Initiate).\nLook directly at one of your warriors within 10 blocks before issuing an order.\n\nEvolution and advanced recruits unlock through future research and rituals.")
    .button("Perform Raise Dead — Skeleton Warrior")
    .button("Command: Follow")
    .button("Command: Guard")
    .button("Command: Assault")
    .button("Back");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection === undefined) return;
    if (response.selection === 0) {
      const result = summonSkeletonWarrior(world, player);
      if (result.ok) {
        try {
          player.dimension.spawnParticle("minecraft:basic_smoke_particle", player.location);
        } catch {
          // Visual effects are best-effort; the verified summon remains authoritative.
        }
        notify(player, "§5The rite is complete. A Skeleton Warrior answers your Grimoire. §7Legion: " + result.ownedCount + "/3.");
      } else if (result.error === "army_capacity_reached") {
        notify(player, "§cYour command capacity is full (3/3).");
      } else {
        notify(player, "§cThe summoning rite failed safely (" + String(result.error || "unknown_error") + "). No unregistered warrior was retained.");
      }
      await showLegion(player, world);
      return;
    }
    if (response.selection >= 1 && response.selection <= 3) {
      const commands = ["follow", "guard", "assault"];
      const command = commands[response.selection - 1];
      const result = commandNearestSkeletonWarrior(world, player, command);
      const labels = {
        follow: "Follow — the warrior stays with you.",
        guard: "Guard — the warrior holds its summoned area.",
        assault: "Assault — the warrior follows and attacks nearby hostile monsters.",
      };
      notify(player, result.ok
        ? "§5Grimoire command: §f" + labels[result.command]
        : result.error === "army_no_vanguard_in_sight"
          ? "§7Look at one of your Skeleton Warriors within 10 blocks, then choose an order."
          : "§cThe order was rejected (" + String(result.error || "unknown_error") + ").");
      await showLegion(player, world);
      return;
    }
    await showMain(player, world);
  } catch {
    notify(player, "§7The Legion page could not be opened. Try again when other screens are closed.");
  }
}

async function showRituals(player, world) {
  if (!isUsablePlayer(player)) return;
  const form = new ActionFormData()
    .title("Rituals, Schools & Spells")
    .body("KNOWN SPELL\nSoul Drain — cast with the Soul Focus. Costs 15 Necrotic Energy.\n\nRITUAL DISCIPLINES\nSoulcraft • Necromancy • Death Magic • Blood Magic • Curses • Dominion\n\nThe Raise Dead rite currently calls the unlocked Skeleton Warrior through the Grimoire. Soul Essence costs will be introduced with a real in-world earning loop; no unavailable currency is charged. Further rituals and mastery unlock through progression.")
    .button("Back to Grimoire");
  try {
    const response = await form.show(player);
    if (!response.canceled) await showMain(player, world);
  } catch {
    notify(player, "§7The ritual index could not be opened. Try again.");
  }
}

export function registerGrimoireSystem(systemApi, world) {
  systemApi.beforeEvents.startup.subscribe((startupEvent) => {
    startupEvent.itemComponentRegistry.registerCustomComponent("hero1230x_arcanum_of_the_dead:grimoire_use", {
      onUse(event) {
        const player = event.source;
        if (!isUsablePlayer(player)) return;
        systemApi.run(() => {
          void showMain(player, world);
        });
      },
    });
  });
}
