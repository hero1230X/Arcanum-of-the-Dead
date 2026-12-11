import { ActionFormData, MessageFormData } from "@minecraft/server-ui";
import { countOwnedUndead, isRegisteredArmyUnit } from "../core/army-registry.js";
import { getPlayerProgress } from "../core/economy.js";
import { getSchoolMasteries } from "../core/school-mastery.js";
import { getPlayerRankProgress, promotePlayerByMerit } from "../core/player-rank.js";
import { EQUIPPABLE_SPELLS, readSpellLoadout, setSpellLoadoutSlot } from "../core/spell-loadout.js";
import { getActivePlayerTitle, getPlayerTitles, setActivePlayerTitle } from "../core/player-titles.js";
import { getRitualReadiness, isNearRitualTable, performRitual } from "../core/ritual-service.js";
import { getPlayerChronicle, recordPlayerEvent } from "../core/player-chronicle.js";
import { commandAllOwnedSkeletonWarriors, commandNearestSkeletonWarrior, dismissOwnedSkeletonWarrior, listOwnedArmyMemorial, recallOwnedSkeletonWarriors, resurrectSkeletonWarrior, SKELETON_WARRIOR_RESURRECTION_COST, summonSkeletonWarrior } from "../core/army-service.js";
import { isUndeadOwnedBy } from "../core/army-ownership.js";
import { acknowledgeRankNotification } from "../core/undead-battle-merit.js";
import { readUndeadProgression, selectUndeadEvolution } from "../core/undead-progression.js";
import {
  getEvolutionPathLabel,
  getLegendaryFormName,
  getUndeadEvolutionProfile,
} from "../core/undead-evolution.js";

const SKELETON_WARRIOR_ID = "arcanum:skeleton_warrior";
const DIMENSIONS = ["overworld", "nether", "the_end"];
const BASE_STATS = Object.freeze({ health: 32, attack: 6, movementSpeed: 0.25, followRange: 28 });
const BRANCH_PATHS = ["oathbound_bulwark", "grave_reaver"];

function notify(player, message) {
  try { player.sendMessage(message); } catch { /* A disconnected player cannot receive UI feedback. */ }
}

function isUsablePlayer(player) {
  return Boolean(player && player.typeId === "minecraft:player" && player.isValid !== false);
}

function rankName(rank) {
  return rank.charAt(0).toUpperCase() + rank.slice(1);
}

function entityName(entity) {
  return typeof entity.nameTag === "string" && entity.nameTag.trim()
    ? entity.nameTag.trim()
    : "Skeleton Warrior";
}

function formatStats(stats) {
  return "Health: " + stats.health + "  |  Melee damage: " + stats.attack +
    "\nMovement speed: " + stats.movementSpeed.toFixed(2) +
    "  |  Follow range: " + stats.followRange + " blocks";
}

function findOwnedWarriors(world, player) {
  const result = [];
  for (const dimensionId of DIMENSIONS) {
    try {
      const dimension = world.getDimension(dimensionId);
      for (const entity of dimension.getEntities({ type: SKELETON_WARRIOR_ID })) {
        if (!entity || entity.isValid === false || !isUndeadOwnedBy(entity, player)) continue;
        const registered = isRegisteredArmyUnit(world, entity.id, player.id);
        if (!registered.ok || !registered.registered) continue;
        const progression = readUndeadProgression(entity);
        if (!progression.ok) continue;
        result.push({ entity, progression: progression.progression });
      }
    } catch {
      // Unloaded or inaccessible dimensions contribute no selectable units.
    }
  }
  return result.slice(0, 3);
}

function showMain(player, world) {
  if (!isUsablePlayer(player)) return;
  const form = new ActionFormData()
    .title("Grimoire of the Grave")
    .body("Forbidden knowledge is divided into two disciplines. Study the dead, perform rites, and command the legion.")
    .button("Raise and Evolve Legion")
    .button("Rituals, Schools & Spells")
    .button("Necromancer Dossier")
    .button("Achievements & Chronicle");
  void form.show(player).then((response) => {
    if (response.canceled || response.selection === undefined) return;
    if (response.selection === 0) void showLegion(player, world);
    if (response.selection === 1) void showRituals(player, world);
    if (response.selection === 2) void showDossier(player, world);
    if (response.selection === 3) void showPlayerChronicle(player, world);
  }).catch(() => notify(player, "§7The Grimoire cannot open while another screen is active. Try again."));
}


function displayPlayerRank(rank) {
  return rank.split("_").map((word) =>
    word.charAt(0).toUpperCase() + word.slice(1)
  ).join(" ");
}

async function showDossier(player, world) {
  if (!isUsablePlayer(player)) return;
  const loaded = getPlayerProgress(player);
  if (!loaded.ok) {
    notify(player, "§cYour Dossier could not be loaded. Your saved profile was not changed.");
    return;
  }
  const progress = loaded.progress;
  const chronicle = getPlayerChronicle(player);
  if (!chronicle.ok) {
    notify(player, "§cYour Chronicle could not be loaded. Your saved profile was not changed.");
    return;
  }
  const stats = chronicle.summary.stats;
  const activeTitle = getActivePlayerTitle(player);
  if (!activeTitle.ok) {
    notify(player, "§cYour active title could not be read. Its saved value was not changed.");
    return;
  }
  const army = countOwnedUndead(world, player.id);
  const armyText = army.ok ? army.count + "/3 registered units" : "Unavailable — the army registry could not be read";
  const rank = getPlayerRankProgress(player);
  if (!rank.ok) {
    notify(player, "§cRank progress could not be loaded. Your saved profile was not changed.");
    return;
  }
  const rankText = rank.maxRank
    ? "Death Sovereign — highest rank attained."
    : rank.eligible
      ? "Next rank available: " + rank.nextRankName + ". Open Rank & Ascension to review and claim it."
      : rank.nextRankName + " — " + rank.missing.length + " requirement(s) remain.";
  const body =
    "ACTIVE TITLE\n" + activeTitle.title.name + "\n\nNECROMANCER RANK\n" + displayPlayerRank(progress.rank) + "\n" + rankText +
    "\n\nSOUL ESSENCE\n" + progress.soulEssence +
    "\n\nNECROTIC ENERGY\n" + progress.necroticEnergy + "/100" +
    "\nRegeneration: 2 every 2 seconds while online. No offline regeneration." +
    "\n\nLEGION\n" + armyText +
    "\n\nLIFETIME RECORD\nSoul Essence recovered: " + stats.soulEssenceEarned +
    "\nSoul Drain casts: " + stats.soulDrainsCast +
    "\nSkeleton Warriors raised: " + stats.skeletonWarriorsRaised +
    "\nChampion paths chosen: " + stats.championPathsChosen +
    "\nAchievements: " + chronicle.summary.unlockedAchievementCount + "/" + chronicle.summary.totalAchievementCount +
    "\n\nSOUL ESSENCE SOURCE\nEarn 1 from an eligible naturally spawned hostile monster when you are the top direct player damage contributor and deal at least 3 damage. Daily limit: 10.";
  const form = new ActionFormData()
    .title("Necromancer Dossier")
    .body(body)
    .button("Rank & Ascension")
    .button("Achievements & Chronicle")
    .button("Titles & Legacy")
    .button("Back to Grimoire");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection === undefined) return;
    if (response.selection === 0) await showRankProgress(player, world);
    else if (response.selection === 1) await showPlayerChronicle(player, world);
    else if (response.selection === 2) await showTitles(player, world);
    else showMain(player, world);
  } catch {
    notify(player, "§7The Dossier could not be opened. Try again when other screens are closed.");
  }
}

async function showTitles(player, world) {
  if (!isUsablePlayer(player)) return;
  const result = getPlayerTitles(player);
  const active = getActivePlayerTitle(player);
  if (!result.ok || !active.ok) {
    notify(player, "§cTitles & Legacy could not be loaded. Your saved data was not changed.");
    return;
  }
  const unlocked = result.titles.filter((title) => title.unlocked);
  const locked = result.titles.filter((title) => !title.unlocked);
  const body = "ACTIVE TITLE\n" + active.title.name + "\n" + active.title.description +
    "\n\nUNLOCKED TITLES\n" +
    unlocked.map((title) => (title.id === active.activeId ? "§a[ACTIVE] " : "§f[AVAILABLE] ") +
      title.name + "\n§7" + title.description).join("\n\n") +
    "\n\nLOCKED TITLES\n" +
    locked.map((title) => "§8[LOCKED] " + title.name + "\n§7" + title.unlock).join("\n\n");
  const form = new ActionFormData()
    .title("Titles & Legacy")
    .body(body);
  for (const title of unlocked) {
    form.button((title.id === active.activeId ? "§a" : "") + title.name);
  }
  form.button("Back to Dossier");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection === undefined) return;
    if (response.selection === unlocked.length) {
      await showDossier(player, world);
      return;
    }
    const selected = unlocked[response.selection];
    if (!selected) return;
    const changed = setActivePlayerTitle(player, selected.id);
    if (!changed.ok) {
      notify(player, "§cTitle selection failed safely (" + String(changed.error) + ").");
    } else {
      notify(player, "§5Your title is now §d" + changed.title.name + "§5.");
    }
    await showTitles(player, world);
  } catch {
    notify(player, "§7Titles & Legacy could not be opened. Try again.");
  }
}


async function showRankProgress(player, world) {
  if (!isUsablePlayer(player)) return;
  const progress = getPlayerRankProgress(player);
  if (!progress.ok) {
    notify(player, "§cRank progress could not be loaded. Your saved profile was not changed.");
    return;
  }
  const body = progress.maxRank
    ? "Death Sovereign is the final necromancer rank. Your standing is complete."
    : [
      "CURRENT RANK\n" + displayPlayerRank(progress.rank),
      "NEXT RANK\n" + progress.nextRankName,
      "COMBINED SCHOOL MASTERY\n" + progress.totalMastery + " points",
      "SCHOOLS AT REQUIRED TIER\n" + progress.qualifiedSchools + " / " + progress.requirement.minimumSchools +
        " at " + progress.schoolThreshold + " points each",
      "",
      "REQUIREMENTS",
      ...progress.missing.map((item) => "§c" + item.label + ": " + item.current + " / " + item.needed +
        " (" + item.remaining + " remaining)"),
      ...(progress.missing.length === 0 ? ["§aAll requirements fulfilled."] : []),
      "",
      "Promotion is free. It does not spend Soul Essence or Necrotic Energy. Claiming advances exactly one rank."
    ].join("\n");
  const form = new ActionFormData()
    .title("Rank & Ascension")
    .body(body);
  if (progress.eligible) form.button("Review Promotion");
  form.button("Back to Dossier");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection === undefined) return;
    if (progress.eligible && response.selection === 0) {
      const confirm = new MessageFormData()
        .title("Confirm Ascension")
        .body("Advance from " + displayPlayerRank(progress.rank) + " to " + progress.nextRankName +
          "? This is a permanent one-rank promotion. No resources will be spent.")
        .button1("Claim Promotion")
        .button2("Not Yet");
      const choice = await confirm.show(player);
      if (!choice.canceled && choice.selection === 0) {
        const result = promotePlayerByMerit(player);
        if (result.ok) notify(player, "§5Ascension complete: §d" + result.rankName + "§5.");
        else notify(player, "§cPromotion could not be completed (" + String(result.error) + ").");
      }
      await showRankProgress(player, world);
      return;
    }
    await showDossier(player, world);
  } catch {
    notify(player, "§7Rank progress could not be opened. Try again.");
  }
}

async function showPlayerChronicle(player, world) {
  if (!isUsablePlayer(player)) return;
  const loaded = getPlayerChronicle(player);
  if (!loaded.ok) {
    notify(player, "§cYour Chronicle could not be read. Your saved data was not changed.");
    return;
  }

  const s = loaded.summary.stats;
  const achievementText = loaded.achievements.map((entry) =>
    (entry.unlocked ? "§a[UNLOCKED] " : "§8[LOCKED] ") + entry.name +
    "\n§7" + entry.description
  ).join("\n\n");
  const eventText = loaded.recentEvents.length
    ? loaded.recentEvents.map((entry) => "§7• " + entry.label).join("\n")
    : "No recorded milestones yet.";
  const body =
    "LIFETIME RECORD\n" +
    "Soul Essence recovered: " + s.soulEssenceEarned +
    "\nSoul Drain casts: " + s.soulDrainsCast +
    "\nSkeleton Warriors raised: " + s.skeletonWarriorsRaised +
    "\nChampion paths chosen: " + s.championPathsChosen +
    "\n\nACHIEVEMENTS (" + loaded.summary.unlockedAchievementCount + "/" +
    loaded.summary.totalAchievementCount + ")\n" + achievementText +
    "\n\nRECENT CHRONICLE\n" + eventText +
    "\n\nPlayer rank remains " + displayPlayerRank(loaded.summary.rank) +
    ". Rank eligibility is based on earned milestones; promotion remains a separate confirmed action.";
  const form = new ActionFormData()
    .title("Achievements & Chronicle")
    .body(body)
    .button("Back to Dossier");
  try {
    const response = await form.show(player);
    if (!response.canceled && response.selection !== undefined) {
      await showDossier(player, world);
    }
  } catch {
    notify(player, "§7The Chronicle could not be opened. Try again.");
  }
}

async function showLegion(player, world) {
  if (!isUsablePlayer(player)) return;
  const owned = countOwnedUndead(world, player.id);
  const warriors = findOwnedWarriors(world, player);
  const countText = owned.ok ? owned.count + "/3" : "unavailable";
  const body = "Active command capacity: " + countText +
    "\nLoaded warriors available for inspection: " + warriors.length +
    "\n\nUnlocked recruit: Skeleton Warrior (Tier 1)." +
    "\nBattle Merit advances each warrior individually." +
    "\nChampion rank unlocks two permanent evolution paths.";
  const form = new ActionFormData()
    .title("Raise and Evolve Legion")
    .body(body)
    .button("Perform Raise Dead — Skeleton Warrior")
    .button("Inspect / Evolve a Warrior")
    .button("Command: Follow")
    .button("Command: Guard")
    .button("Command: Assault")
    .button("Recall All — Follow")
    .button("Group Order: Guard")
    .button("Group Order: Assault")
    .button("Legion Memorial — Restore Fallen Warriors")
    .button("Back");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection === undefined) return;
    if (response.selection === 0) {
      const result = summonSkeletonWarrior(world, player);
      if (result.ok) {
        try { player.dimension.spawnParticle("minecraft:basic_smoke_particle", player.location); } catch { /* Best-effort presentation. */ }
        notify(player, "§5The rite is complete. A Skeleton Warrior answers your Grimoire. §7Legion: " + result.ownedCount + "/3.");
      } else if (result.error === "army_capacity_reached") {
        notify(player, "§cYour command capacity is full (3/3).");
      } else {
        notify(player, "§cThe summoning rite failed safely (" + String(result.error || "unknown_error") + "). No unregistered warrior was retained.");
      }
      await showLegion(player, world);
      return;
    }
    if (response.selection === 1) {
      await showOwnedWarriors(player, world);
      return;
    }
    if (response.selection >= 2 && response.selection <= 4) {
      const command = ["follow", "guard", "assault"][response.selection - 2];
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
    if (response.selection === 8) {
      await showLegionMemorial(player, world, page);
      return;
    }
    if (response.selection >= 5 && response.selection <= 7) {
      const command = ["follow", "guard", "assault"][response.selection - 5];
      const result = command === "follow"
        ? recallOwnedSkeletonWarriors(world, player)
        : commandAllOwnedSkeletonWarriors(world, player, command);
      const label = command === "follow" ? "Recall — all loaded warriors ordered to Follow."
        : command === "guard" ? "Group Guard — loaded warriors ordered to Guard."
          : "Group Assault — loaded warriors ordered to Assault.";
      notify(player, result.ok
        ? "§5" + label + " §7Updated: " + result.succeeded + "/" + result.total +
          (result.failed ? " (" + result.failed + " rejected)." : ".")
        : result.error === "army_no_loaded_owned_units"
          ? "§7No registered warriors are currently loaded to receive this order."
          : "§cThe group order was rejected (" + String(result.error || "unknown_error") + ").");
      await showLegion(player, world);
      return;
    }
    showMain(player, world);
  } catch {
    notify(player, "§7The Legion page could not be opened. Try again when other screens are closed.");
  }
}

async function showOwnedWarriors(player, world) {
  if (!isUsablePlayer(player)) return;
  const warriors = findOwnedWarriors(world, player);
  if (warriors.length === 0) {
    notify(player, "§7No registered Skeleton Warriors are currently loaded. Summon one or approach its loaded area.");
    await showLegion(player, world);
    return;
  }
  const form = new ActionFormData()
    .title("Legion Roster")
    .body("Select a warrior to inspect its individual Battle Merit, rank, and evolution path.");
  for (const entry of warriors) {
    const p = entry.progression;
    const branch = getEvolutionPathLabel(p.evolutionPath);
    form.button(entityName(entry.entity) + "\n" + rankName(p.rank) + " — " +
      p.battleMerit + "/1000 Merit" + (branch ? "\nPath: " + branch : ""));
  }
  form.button("Back");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection === undefined) return;
    if (response.selection === warriors.length) {
      await showLegion(player, world);
      return;
    }
    const selected = warriors[response.selection];
    if (selected) await showWarriorProfile(player, world, selected.entity);
  } catch {
    notify(player, "§7The roster could not be opened. Try again.");
  }
}

async function showWarriorProfile(player, world, entity) {
  if (!isUsablePlayer(player) || !entity || entity.isValid === false ||
      !isUndeadOwnedBy(entity, player)) return;
  const loaded = readUndeadProgression(entity);
  if (!loaded.ok) {
    notify(player, "§cThis warrior's progression data is unavailable and was not changed.");
    return;
  }
  const p = loaded.progression;
  const profile = getUndeadEvolutionProfile(p.rank, p.evolutionPath);
  const stats = profile?.stats || BASE_STATS;
  const pathLabel = getEvolutionPathLabel(p.evolutionPath);
  const nextForm = getLegendaryFormName(p.evolutionPath);
  const nextThreshold = p.rank === "standard" ? 100 : p.rank === "advanced" ? 300 : 650;
  const body = "Base species tier: " + p.baseTier +
    "\nRank: " + rankName(p.rank) +
    "\nBattle Merit: " + p.battleMerit + "/1000" +
    "\nCurrent form: " + (profile?.name || (p.rank === "champion" ? "Elite appearance — awaiting Champion choice" : rankName(p.rank) + " Skeleton Warrior")) +
    "\n\n" + formatStats(stats) +
    (p.evolutionPath
      ? "\n\nPermanent path: " + pathLabel +
        "\nAbility: " + profile.ability.name +
        "\n" + profile.ability.description +
        "\nLegendary destination: " + nextForm
      : p.rank === "champion"
        ? "\n\nTwo Champion transformations are unlocked. Choose one permanent path in the Grimoire."
        : "\n\nNext rank threshold: " + nextThreshold + " Merit.");
  const form = new ActionFormData().title(entityName(entity)).body(body);
  const canChoose = p.rank === "champion" && p.evolutionPath === null;
  if (canChoose) form.button("Choose Champion Evolution");
  const dismissIndex = canChoose ? 1 : 0;
  form.button("Dismiss this Warrior");
  form.button("Back to Legion Roster");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection === undefined) return;
    if (canChoose && response.selection === 0) {
      await showEvolutionChoices(player, world, entity);
      return;
    }
    if (response.selection === dismissIndex) {
      await confirmDismissWarrior(player, world, entity);
      return;
    }
    await showOwnedWarriors(player, world);
  } catch {
    notify(player, "§7The warrior profile could not be opened. Try again.");
  }
}

async function confirmDismissWarrior(player, world, entity) {
  if (!isUsablePlayer(player) || !entity || entity.isValid === false ||
      entity.typeId !== SKELETON_WARRIOR_ID || !isUndeadOwnedBy(entity, player)) {
    notify(player, "§cThis warrior is no longer eligible for dismissal.");
    return;
  }
  const form = new MessageFormData()
    .title("Dismiss Skeleton Warrior")
    .body(
      "Permanently dismiss " + entityName(entity) + "?\n\n" +
      "The entity will be removed and its command-capacity slot freed. Its Battle Merit and evolution record will be lost.\n\n" +
      "This cannot be undone."
    )
    .button1("Dismiss Warrior")
    .button2("Keep Warrior");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection !== 0) {
      await showWarriorProfile(player, world, entity);
      return;
    }
    const result = dismissOwnedSkeletonWarrior(world, player, entity);
    if (result.ok) {
      notify(player, "§7" + entityName(entity) + " was dismissed. Legion capacity has been freed.");
      await showOwnedWarriors(player, world);
      return;
    }
    notify(player, "§cDismissal failed safely (" + String(result.error || "unknown_error") + ").");
    await showWarriorProfile(player, world, entity);
  } catch {
    notify(player, "§7The dismissal confirmation failed. The warrior was not intentionally dismissed.");
  }
}

async function showEvolutionChoices(player, world, entity) {
  if (!isUsablePlayer(player) || !entity || entity.isValid === false ||
      !isUndeadOwnedBy(entity, player)) return;
  const loaded = readUndeadProgression(entity);
  if (!loaded.ok || loaded.progression.rank !== "champion" ||
      loaded.progression.evolutionPath !== null) {
    notify(player, "§7This warrior is not currently awaiting a Champion evolution choice.");
    await showWarriorProfile(player, world, entity);
    return;
  }
  const bulwark = getUndeadEvolutionProfile("champion", "oathbound_bulwark");
  const reaver = getUndeadEvolutionProfile("champion", "grave_reaver");
  const form = new ActionFormData()
    .title("Choose a Champion Evolution")
    .body(
      "This choice is permanent. Choose one branch. It determines the Legendary final form at 1,000 Merit.\n\n" +
      "OATHBOUND BULWARK — Defensive guardian\n" + formatStats(bulwark.stats) +
      "\n" + bulwark.ability.name + ": " + bulwark.ability.description +
      "\nLegendary destination: Sepulchral Warden\n\n" +
      "GRAVE REAVER — Offensive executioner\n" + formatStats(reaver.stats) +
      "\n" + reaver.ability.name + ": " + reaver.ability.description +
      "\nLegendary destination: Soulrender Knight"
    )
    .button("Oathbound Bulwark", bulwark.texture)
    .button("Grave Reaver", reaver.texture)
    .button("Back");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection === undefined) return;
    if (response.selection === 2) {
      await showWarriorProfile(player, world, entity);
      return;
    }
    const path = BRANCH_PATHS[response.selection];
    if (path) await confirmEvolutionChoice(player, world, entity, path);
  } catch {
    notify(player, "§7The evolution profiles could not be opened. Try again.");
  }
}

async function confirmEvolutionChoice(player, world, entity, path) {
  if (!isUsablePlayer(player) || !isUndeadOwnedBy(entity, player)) return;
  const profile = getUndeadEvolutionProfile("champion", path);
  if (!profile) return;
  const form = new MessageFormData()
    .title("Confirm Permanent Evolution")
    .body(
      "Lock " + profile.name + " as this warrior's permanent path?\n\n" +
      "Role: " + profile.role +
      "\nLegendary final form: " + profile.legendaryForm +
      "\n\nThis selection cannot be reversed. The other branch will be unavailable."
    )
    .button1("Lock " + profile.name)
    .button2("Go Back");
  try {
    const response = await form.show(player);
    if (response.canceled) return;
    if (response.selection !== 0) {
      await showEvolutionChoices(player, world, entity);
      return;
    }
    const result = selectUndeadEvolution(entity, path);
    if (!result.ok) {
      notify(player, "§cEvolution was not applied (" + String(result.error || "unknown_error") + "). No choice was reported as successful.");
      await showWarriorProfile(player, world, entity);
      return;
    }
    recordPlayerEvent(player, "champion_path_chosen");
    notify(player, "§5Permanent path locked: §f" + profile.name + "§5. Champion form applied.");
    if (result.progression.rank === "legendary") {
      const finalForm = getUndeadEvolutionProfile("legendary", path);
      if (finalForm) {
        notify(player, "§dLegendary transformation unlocked: §f" + finalForm.name + "§d.");
        acknowledgeRankNotification(entity, "legendary");
      }
    } else {
      notify(player, "§7At 1,000 Battle Merit, this warrior will become " + profile.legendaryForm + ".");
    }
    if (!result.visualSync?.ok) {
      notify(player, "§cThe path is saved, but its model/stat event failed. Reopen the Grimoire after the next reload.");
    }
    await showWarriorProfile(player, world, entity);
  } catch {
    notify(player, "§7The evolution confirmation could not be completed. The branch was not reported as selected.");
  }
}

async function showLegionMemorial(player, world, page = 0) {
  if (!isUsablePlayer(player)) return;
  const memorial = listOwnedArmyMemorial(world, player);
  if (!memorial.ok) {
    notify(player, "§cThe Legion Memorial could not be read. Its saved records were not changed.");
    return;
  }
  if (memorial.records.length === 0) {
    notify(player, "§7No fallen Skeleton Warriors are recorded in your Legion Memorial.");
    await showLegion(player, world);
    return;
  }
  const pageSize = 8;
  const pageCount = Math.ceil(memorial.records.length / pageSize);
  const safePage = Math.max(0, Math.min(pageCount - 1, Number.isInteger(page) ? page : 0));
  const startIndex = safePage * pageSize;
  const entries = memorial.records.slice(startIndex, startIndex + pageSize);
  const form = new ActionFormData()
    .title("Legion Memorial")
    .body(
      "Fallen warriors are preserved here with their individual Battle Merit and permanent evolution path. " +
      "Restoration creates the warrior near you and costs " + SKELETON_WARRIOR_RESURRECTION_COST +
      " Necrotic Energy. Soul Essence is not charged.\n\n" +
      "Showing " + (startIndex + 1) + "–" + (startIndex + entries.length) + " of " + memorial.records.length + " records."
    );
  for (const record of entries) {
    const pathLabel = getEvolutionPathLabel(record.evolutionPath);
    form.button(
      record.name + "\n" + rankName(record.rank) + " — " + record.battleMerit + "/1000 Merit" +
      (pathLabel ? "\n" + pathLabel : "")
    );
  }
  let previousIndex = -1;
  let nextIndex = -1;
  let backIndex;
  let buttonIndex = entries.length;
  if (safePage > 0) {
    previousIndex = buttonIndex;
    form.button("Previous Page");
    buttonIndex += 1;
  }
  if (safePage + 1 < pageCount) {
    nextIndex = buttonIndex;
    form.button("Next Page");
    buttonIndex += 1;
  }
  backIndex = buttonIndex;
  form.button("Back to Legion");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection === undefined) return;
    if (response.selection < entries.length) {
      const selected = entries[response.selection];
      if (selected) await confirmResurrection(player, world, selected, safePage);
      return;
    }
    if (response.selection === previousIndex) {
      await showLegionMemorial(player, world, safePage - 1);
      return;
    }
    if (response.selection === nextIndex) {
      await showLegionMemorial(player, world, safePage + 1);
      return;
    }
    if (response.selection === backIndex) await showLegion(player, world);
  } catch {
    notify(player, "§7The Legion Memorial could not be opened. Try again.");
  }
}

async function confirmResurrection(player, world, record, page = 0) {
  if (!isUsablePlayer(player)) return;
  const path = getEvolutionPathLabel(record.evolutionPath) || "No Champion branch selected";
  const form = new MessageFormData()
    .title("Restore Fallen Warrior")
    .body(
      "Restore " + record.name + "?\n\n" +
      "Rank: " + rankName(record.rank) + "\nBattle Merit: " + record.battleMerit + "/1000" +
      "\nPath: " + path +
      "\nLast known site: " + record.deathLocation.x + ", " + record.deathLocation.y + ", " +
      record.deathLocation.z + " (" + record.deathDimension + ")" +
      "\n\nThe warrior will return near you with its recorded progression. " +
      "Cost: " + SKELETON_WARRIOR_RESURRECTION_COST + " Necrotic Energy. This consumes the memorial record."
    )
    .button1("Restore Warrior")
    .button2("Keep Memorial");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection !== 0) {
      await showLegionMemorial(player, world, page);
      return;
    }
    const result = resurrectSkeletonWarrior(world, player, record.recordId);
    if (result.ok) {
      notify(player, "§5" + record.name + " has returned to your legion with its recorded Battle Merit and evolution path.");
      await showLegion(player, world);
      return;
    }
    const messages = {
      army_resurrection_energy_insufficient: "You need " + SKELETON_WARRIOR_RESURRECTION_COST + " Necrotic Energy to restore this warrior.",
      army_capacity_reached: "Your legion is already at its 3-unit capacity.",
      army_world_capacity_reached: "The world army registry is full.",
      army_resurrection_recovery_pending: "A previous restoration is still being reconciled. No second warrior was created.",
    };
    notify(player, "§c" + (messages[result.error] || "Restoration failed safely (" + String(result.error || "unknown_error") + ")."));
    await showLegionMemorial(player, world, page);
  } catch {
    notify(player, "§7The restoration confirmation failed. The memorial record was not intentionally consumed.");
  }
}

function spellLoadoutSummary(loadout) {
  return loadout.slots.map((spellId, index) => {
    const spell = spellId ? EQUIPPABLE_SPELLS[spellId] : null;
    return "Slot " + (index + 1) + ": " + (spell ? spell.name + " — " + spell.school : "Empty");
  }).join("\n");
}

async function showRituals(player, world) {
  if (!isUsablePlayer(player)) return;
  const mastery = getSchoolMasteries(player);
  if (!mastery.ok) {
    notify(player, "§cSchool mastery could not be loaded. Your saved profile was not changed.");
    return;
  }
  const loadout = readSpellLoadout(player);
  if (!loadout.ok) {
    notify(player, "§cYour spell loadout could not be read. Its saved data was not changed.");
    return;
  }
  const body =
    "SPELLBOOK — SIX SCHOOLS\n\n" +
    "SOULCRAFT\nSoul Mend Focus — restore up to 4 health. Cost: 18 Necrotic Energy. Cooldown: 15 seconds.\n\n" +
    "NECROMANCY\nRaise Dead — use the Grimoire to summon a Skeleton Warrior. No Soul Essence cost is currently charged.\n\n" +
    "DEATH MAGIC\nSoul Focus — Soul Drain deals 6 damage and restores up to 3 health. Cost: 15 Necrotic Energy. Cooldown: 6 seconds.\n\n" +
    "BLOOD MAGIC\nSanguine Bolt Focus — sacrifice 3 health (must remain at least 4), then deal 8 magic damage. Cost: 10 Necrotic Energy. Cooldown: 12 seconds.\n\n" +
    "CURSES\nWithering Hex Focus — apply Weakness I and Slowness I for 6 seconds. Cost: 18 Necrotic Energy. Cooldown: 16 seconds.\n\n" +
    "DOMINION\nLegion Rally Focus — grant Strength I and Speed I to your living registered Skeleton Warriors within 12 blocks for 8 seconds. Cost: 25 Necrotic Energy. Cooldown: 30 seconds.\n\n" +
    "SPELL LOADOUT\n" + spellLoadoutSummary(loadout.loadout) + "\n\n" +
    "Focus items can cast only spells equipped in these three slots. Soul Drain is equipped by default. " +
    "Each successful discipline action grants 5 mastery points in that school's independent track.";
  const form = new ActionFormData()
    .title("Rituals, Schools & Spellbook")
    .body(body)
    .button("Ritual Chamber — Enchanting Table")
    .button("Manage Spell Loadout")
    .button("View School Mastery")
    .button("Back to Grimoire");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection === undefined) return;
    if (response.selection === 0) await showRitualChamber(player, world);
    else if (response.selection === 1) await showSpellLoadout(player, world);
    else if (response.selection === 2) await showSchoolMastery(player, world);
    else showMain(player, world);
  } catch {
    notify(player, "§7The spellbook could not be opened. Try again.");
  }
}

function ritualStatus(player, world, ritualId, currentTick) {
  const readiness = getRitualReadiness(player, ritualId, currentTick);
  if (!readiness.ok) return readiness.error === "ritual_table_required" ? "Ritual Table required" : "Unavailable";
  if (readiness.cooldown) return "Cooling down";
  if (!readiness.ready) {
    if (readiness.energyAfter !== null && readiness.energyAfter > 100) return "Necrotic Energy reserve too high";
    return "Missing ingredients";
  }
  return "Ready";
}

async function showRitualChamber(player, world) {
  if (!isUsablePlayer(player)) return;
  if (!isNearRitualTable(player)) {
    notify(player, "§7Stand beside an Enchanting Table to use it as an Arcanum Ritual Table.");
    await showRituals(player, world);
    return;
  }
  let currentTick = 0;
  try {
    const tick = world.getAbsoluteTime();
    if (Number.isSafeInteger(tick) && tick >= 0) currentTick = tick;
  } catch {
    notify(player, "§cThe current world tick could not be read. No ritual was performed.");
    return;
  }
  const soul = ritualStatus(player, world, "soul_convergence", currentTick);
  const ward = ritualStatus(player, world, "crypt_ward", currentTick);
  const form = new ActionFormData()
    .title("Ritual Chamber")
    .body(
      "The Enchanting Table is attuned as your Ritual Table. Rituals consume physical ingredients only after all checks pass.\n\n" +
      "SOUL CONVERGENCE — " + soul +
      "\nConverts Ghast Tear ×1, Amethyst Shard ×2, and Bone ×4 into 30 Necrotic Energy. " +
      "Requires enough room below the 100 Energy cap. Cooldown: 30 seconds.\n\n" +
      "CRYPT WARD — " + ward +
      "\nConsumes Soul Sand ×2, Glowstone Dust ×1, and Iron Ingot ×1 to grant Resistance I for 30 seconds. " +
      "Cooldown: 60 seconds."
    );
  if (soul === "Ready") form.button("Perform Soul Convergence");
  if (ward === "Ready") form.button("Perform Crypt Ward");
  form.button("Back to Spellbook");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection === undefined) return;
    const actions = [];
    if (soul === "Ready") actions.push("soul_convergence");
    if (ward === "Ready") actions.push("crypt_ward");
    if (response.selection >= actions.length) {
      await showRituals(player, world);
      return;
    }
    const ritualId = actions[response.selection];
    const result = performRitual(player, ritualId, currentTick);
    if (result.ok) {
      notify(player, ritualId === "soul_convergence"
        ? "§5Soul Convergence complete. Restored 30 Necrotic Energy."
        : "§5Crypt Ward raised. Resistance I will last 30 seconds.");
    } else {
      const messages = {
        ritual_table_required: "The Ritual Table is no longer in range.",
        ritual_ingredients_missing: "The required ingredients are no longer in your inventory.",
        ritual_energy_near_cap: "Your Necrotic Energy reserve is too high for Soul Convergence.",
        ritual_cooldown: "That ritual is still cooling down.",
        profile_write_failed: "The ritual could not save its resource change. Its ingredients were restored where possible.",
        ritual_inventory_rollback_failed: "A ritual transaction needs recovery. Check your inventory before retrying.",
        ritual_effect_ambiguous: "The ward's effect outcome was uncertain. Ingredients were retained as spent to prevent a free duplicate ritual.",
      };
      notify(player, "§c" + (messages[result.error] || "Ritual failed safely (" + String(result.error) + ")."));
    }
    await showRitualChamber(player, world);
  } catch {
    notify(player, "§7The Ritual Chamber could not be opened. Try again.");
  }
}

async function showSpellLoadout(player, world) {
  if (!isUsablePlayer(player)) return;
  const loaded = readSpellLoadout(player);
  if (!loaded.ok) {
    notify(player, "§cYour spell loadout could not be read. Its saved data was not changed.");
    return;
  }
  const form = new ActionFormData()
    .title("Grimoire Spell Loadout")
    .body("Choose a slot to assign or clear. Each spell may occupy only one slot.\n\n" +
      spellLoadoutSummary(loaded.loadout));
  for (let index = 0; index < loaded.loadout.slots.length; index += 1) {
    const spellId = loaded.loadout.slots[index];
    const spell = spellId ? EQUIPPABLE_SPELLS[spellId] : null;
    form.button("Configure Slot " + (index + 1) + (spell ? "\n" + spell.name : "\nEmpty"));
  }
  form.button("Back to Spellbook");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection === undefined) return;
    if (response.selection < 3) {
      await showSpellSlot(player, world, response.selection);
      return;
    }
    await showRituals(player, world);
  } catch {
    notify(player, "§7The spell loadout could not be opened. Try again.");
  }
}

async function showSpellSlot(player, world, slotIndex) {
  if (!isUsablePlayer(player) || !Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex > 2) return;
  const loaded = readSpellLoadout(player);
  if (!loaded.ok) {
    notify(player, "§cYour spell loadout could not be read. Its saved data was not changed.");
    return;
  }
  const occupiedElsewhere = new Set(loaded.loadout.slots.filter((id, index) => index !== slotIndex && id));
  const options = Object.values(EQUIPPABLE_SPELLS).filter((spell) => !occupiedElsewhere.has(spell.id));
  const form = new ActionFormData()
    .title("Configure Spell Slot " + (slotIndex + 1))
    .body("Select a spell for this slot. A spell already assigned to another slot is unavailable.");
  for (const spell of options) form.button(spell.name + "\n" + spell.school);
  const clearIndex = options.length;
  form.button("Clear Slot");
  form.button("Back to Loadout");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection === undefined) return;
    let spellId = null;
    if (response.selection < options.length) spellId = options[response.selection].id;
    else if (response.selection !== clearIndex) {
      await showSpellLoadout(player, world);
      return;
    }
    const saved = setSpellLoadoutSlot(player, slotIndex, spellId);
    if (!saved.ok) {
      notify(player, "§cThe spell slot was not changed (" + String(saved.error) + ").");
    } else {
      const spell = spellId ? EQUIPPABLE_SPELLS[spellId] : null;
      notify(player, spell ? "§5Equipped " + spell.name + " in slot " + (slotIndex + 1) + "."
        : "§7Spell slot " + (slotIndex + 1) + " cleared.");
    }
    await showSpellLoadout(player, world);
  } catch {
    notify(player, "§7The spell slot could not be configured. Try again.");
  }
}

async function showSchoolMastery(player, world) {
  if (!isUsablePlayer(player)) return;
  const result = getSchoolMasteries(player);
  if (!result.ok) {
    notify(player, "§cSchool mastery could not be loaded. Your saved profile was not changed.");
    return;
  }
  const rows = result.schools.map((school) =>
    school.name.toUpperCase() + " — " + school.tier.toUpperCase() +
    "\nMastery: " + school.points + "/1000" +
    (school.nextThreshold === null
      ? "\n§dGrandmaster — maximum mastery reached."
      : "\nNext tier in " + school.pointsToNext + " points (at " + school.nextThreshold + ").")
  );
  const form = new ActionFormData()
    .title("School Mastery")
    .body(
      "Mastery is tracked separately for each school and contributes to player-rank eligibility. It never promotes you automatically or spends Soul Essence.\n\n" +
      rows.join("\n\n")
    )
    .button("Back to Spellbook")
    .button("Back to Grimoire");
  try {
    const response = await form.show(player);
    if (response.canceled || response.selection === undefined) return;
    if (response.selection === 0) await showRituals(player, world);
    else showMain(player, world);
  } catch {
    notify(player, "§7The mastery index could not be opened. Try again.");
  }
}

export function registerGrimoireSystem(systemApi, world) {
  systemApi.beforeEvents.startup.subscribe((startupEvent) => {
    startupEvent.itemComponentRegistry.registerCustomComponent("hero1230x_arcanum_of_the_dead:grimoire_use", {
      onUse(event) {
        const player = event.source;
        if (!isUsablePlayer(player)) return;
        systemApi.run(() => showMain(player, world));
      },
    });
  });
}
