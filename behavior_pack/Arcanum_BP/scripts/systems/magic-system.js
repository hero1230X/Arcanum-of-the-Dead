import { adjustResource, getPlayerProgress, RESOURCE_CAPS } from "../core/economy.js";
import { registerSystem } from "../core/registry.js";
import { isSpellEquipped } from "../core/spell-loadout.js";
import { createSoulDrainService, SOUL_DRAIN_CONFIG } from "../spells/soul-drain.js";
import { createSoulMendService, SOUL_MEND_CONFIG } from "../spells/soul-mend.js";
import { createSanguineBoltService, SANGUINE_BOLT_CONFIG } from "../spells/sanguine-bolt.js";
import { createWitheringHexService, WITHERING_HEX_CONFIG } from "../spells/withering-hex.js";
import { createLegionRallyService, LEGION_RALLY_CONFIG } from "../spells/legion-rally.js";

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
  return adjustResource(player, "necrotic_energy", MAGIC_REGENERATION.amount, "credit");
}

function notify(player, result) {
  if (!result || result.error === "cooldown") return;
  let message;
  switch (result.error) {
    case "spell_not_equipped":
      message = "§7This focus is not equipped in your Grimoire spell loadout. Open the spellbook to assign it to a slot.";
      break;
    case "spell_loadout_invalid":
    case "spell_loadout_storage_invalid":
    case "spell_loadout_json_invalid":
    case "spell_loadout_read_failed":
      message = "§cYour saved spell loadout could not be read. It was not overwritten.";
      break;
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
  send(player, message);
}

function send(player, message) {
  try { player.sendMessage(message); }
  catch { /* Player may disconnect between item use and notification. */ }
}

function notifySpell(player, result, spellName, successMessage, errors = {}) {
  if (!result || result.error === "cooldown" || result.error === "caster_invalid" || result.error === "tick_invalid") return;
  const message = result.ok
    ? successMessage(result)
    : (errors[result.error] || ("§c" + spellName + " failed (" + String(result.error || "unknown_error") + ")."));
  send(player, message);
}

export function registerMagicSystem(systemApi, world) {
  const spells = {
    soulDrain: createSoulDrainService(),
    soulMend: createSoulMendService(),
    sanguineBolt: createSanguineBoltService(),
    witheringHex: createWitheringHexService(),
    legionRally: createLegionRallyService(),
  };

  systemApi.beforeEvents.startup.subscribe((startupEvent) => {
    const registry = startupEvent.itemComponentRegistry;
    registry.registerCustomComponent("arcanum:soul_focus_use", {
      onUse(event) {
        const equipped = isSpellEquipped(event.source, "soul_drain");
        if (!equipped.ok || !equipped.equipped) {
          notify(event.source, { error: equipped.ok ? "spell_not_equipped" : equipped.error });
          return;
        }
        const result = spells.soulDrain.cast(event.source, systemApi.currentTick);
        notify(event.source, result);
      },
    });
    registry.registerCustomComponent("arcanum:soul_mend_focus_use", {
      onUse(event) {
        const equipped = isSpellEquipped(event.source, "soul_mend");
        if (!equipped.ok || !equipped.equipped) { notify(event.source, { error: equipped.ok ? "spell_not_equipped" : equipped.error }); return; }
        const result = spells.soulMend.cast(event.source, systemApi.currentTick);
        notifySpell(event.source, result, "Soul Mend",
          (value) => "§bSoul Mend restored " + value.healed + " health.");
      },
    });
    registry.registerCustomComponent("arcanum:sanguine_bolt_focus_use", {
      onUse(event) {
        const equipped = isSpellEquipped(event.source, "sanguine_bolt");
        if (!equipped.ok || !equipped.equipped) { notify(event.source, { error: equipped.ok ? "spell_not_equipped" : equipped.error }); return; }
        const result = spells.sanguineBolt.cast(event.source, systemApi.currentTick);
        notifySpell(event.source, result, "Sanguine Bolt",
          (value) => "§cSanguine Bolt dealt " + value.damage + " magic damage. §7You sacrificed " +
            value.healthSacrificed + " health.",
          {
            insufficient_energy: "§cSanguine Bolt requires " + SANGUINE_BOLT_CONFIG.energyCost + " Necrotic Energy.",
            insufficient_health: "§cSanguine Bolt requires enough health to remain above " +
              SANGUINE_BOLT_CONFIG.minimumRemainingHealth + ".",
            no_valid_hostile_target: "§7Sanguine Bolt requires a hostile monster in your line of sight.",
            target_immune: "§7The target resisted the bolt. Your health and energy were restored.",
            cost_refund_failed: "§cThe bolt failed and one or more costs could not be restored.",
            damage_execution_failed: "§cDamage resolution failed ambiguously; the health and energy costs were retained.",
          });
      },
    });
    registry.registerCustomComponent("arcanum:withering_hex_focus_use", {
      onUse(event) {
        const equipped = isSpellEquipped(event.source, "withering_hex");
        if (!equipped.ok || !equipped.equipped) { notify(event.source, { error: equipped.ok ? "spell_not_equipped" : equipped.error }); return; }
        const result = spells.witheringHex.cast(event.source, systemApi.currentTick);
        notifySpell(event.source, result, "Withering Hex",
          (value) => "§5Withering Hex applied " + value.effectsApplied.join(" and ") + ".",
          {
            insufficient_energy: "§cWithering Hex requires " + WITHERING_HEX_CONFIG.cost + " Necrotic Energy.",
            no_valid_hostile_target: "§7Withering Hex requires a hostile monster in your line of sight.",
            effect_application_failed: "§7The target resisted the curse. No energy was spent.",
          });
      },
    });
    registry.registerCustomComponent("arcanum:legion_rally_focus_use", {
      onUse(event) {
        const equipped = isSpellEquipped(event.source, "legion_rally");
        if (!equipped.ok || !equipped.equipped) { notify(event.source, { error: equipped.ok ? "spell_not_equipped" : equipped.error }); return; }
        const result = spells.legionRally.cast(world, event.source, systemApi.currentTick);
        notifySpell(event.source, result, "Legion Rally",
          (value) => "§6Legion Rally strengthened " + value.buffedCount + " registered allies.",
          {
            insufficient_energy: "§cLegion Rally requires " + LEGION_RALLY_CONFIG.cost + " Necrotic Energy.",
            no_owned_undead_in_range: "§7No living registered Skeleton Warriors of yours are within " +
              LEGION_RALLY_CONFIG.range + " blocks.",
            effect_application_failed: "§7Your legion could not receive the rally effects. No energy was spent.",
          });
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
      try { players = world.getAllPlayers(); }
      catch { return; }
      if (!Array.isArray(players)) return;
      for (const player of players) regenerateNecroticEnergy(player);
    }, MAGIC_REGENERATION.intervalTicks);
  });
}
