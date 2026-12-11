import {
  PLAYER_PROFILE_ACHIEVEMENT_IDS,
  PLAYER_PROFILE_EVENT_IDS,
  readProfile,
  transactProfile,
} from "./player-profile.js";

export const PLAYER_CHRONICLE_MAX_EVENTS = 32;

const EVENT_STAT_FIELDS = Object.freeze({
  soul_essence_earned: "soulEssenceEarned",
  soul_drain_cast: "soulDrainsCast",
  skeleton_warrior_raised: "skeletonWarriorsRaised",
  champion_path_chosen: "championPathsChosen",
});

export const PLAYER_ACHIEVEMENTS = Object.freeze([
  Object.freeze({ id: "essence_awakening", name: "First Echo", description: "Recover your first Soul Essence.", field: "soulEssenceEarned", threshold: 1 }),
  Object.freeze({ id: "tenfold_tithe", name: "Tenfold Tithe", description: "Recover 10 Soul Essence over your adventures.", field: "soulEssenceEarned", threshold: 10 }),
  Object.freeze({ id: "fifty_souls", name: "Keeper of Fifty", description: "Recover 50 Soul Essence over your adventures.", field: "soulEssenceEarned", threshold: 50 }),
  Object.freeze({ id: "first_soul_drain", name: "First Siphon", description: "Successfully cast Soul Drain once.", field: "soulDrainsCast", threshold: 1 }),
  Object.freeze({ id: "adept_drainer", name: "Adept of the Siphon", description: "Successfully cast Soul Drain 25 times.", field: "soulDrainsCast", threshold: 25 }),
  Object.freeze({ id: "first_vanguard", name: "First Vanguard", description: "Raise a Skeleton Warrior.", field: "skeletonWarriorsRaised", threshold: 1 }),
  Object.freeze({ id: "triumvirate", name: "Triumvirate", description: "Raise three Skeleton Warriors over time.", field: "skeletonWarriorsRaised", threshold: 3 }),
  Object.freeze({ id: "champion_path", name: "A Chosen Oath", description: "Choose a permanent Champion evolution path.", field: "championPathsChosen", threshold: 1 }),
]);

const EVENT_LABELS = Object.freeze({
  soul_essence_earned: "Recovered Soul Essence",
  soul_drain_cast: "Cast Soul Drain",
  skeleton_warrior_raised: "Raised a Skeleton Warrior",
  champion_path_chosen: "Chose a Champion path",
});

function appendEvent(profile, eventId) {
  profile.chronicle.push(eventId);
  if (profile.chronicle.length > PLAYER_CHRONICLE_MAX_EVENTS) {
    profile.chronicle.splice(0, profile.chronicle.length - PLAYER_CHRONICLE_MAX_EVENTS);
  }
}

function notifyUnlockedAchievements(player, unlockedIds) {
  for (const id of unlockedIds) {
    const achievement = PLAYER_ACHIEVEMENTS.find((entry) => entry.id === id);
    if (!achievement) continue;
    try { player.sendMessage("§6Achievement unlocked: §f" + achievement.name + "§6."); }
    catch { /* Persisted achievement remains unlocked if the player disconnects. */ }
  }
}

function unlockAchievements(profile) {
  const unlocked = [];
  for (const item of PLAYER_ACHIEVEMENTS) {
    if (profile.stats[item.field] < item.threshold || profile.achievements.includes(item.id)) continue;
    profile.achievements.push(item.id);
    unlocked.push(item.id);
  }
  return unlocked;
}

export function recordPlayerEvent(player, eventId) {
  if (!PLAYER_PROFILE_EVENT_IDS.includes(eventId) || !EVENT_STAT_FIELDS[eventId]) {
    return { ok: false, error: "player_event_unknown" };
  }
  let unlockedAchievements = [];
  const result = transactProfile(player, (draft) => {
    const field = EVENT_STAT_FIELDS[eventId];
    if (draft.stats[field] >= Number.MAX_SAFE_INTEGER) {
      return { ok: false, error: "player_stat_overflow" };
    }
    draft.stats[field] += 1;
    appendEvent(draft, eventId);
    unlockedAchievements = unlockAchievements(draft);
  });
  if (!result.ok) return result;
  notifyUnlockedAchievements(player, unlockedAchievements);
  return { ok: true, profile: result.profile, unlockedAchievements };
}

export function creditSoulEssenceReward(player, rewardId) {
  if (typeof rewardId !== "string" || rewardId.length === 0 || rewardId.length > 128) {
    return { ok: false, error: "soul_essence_reward_id_invalid" };
  }
  const loaded = readProfile(player);
  if (!loaded.ok) return loaded;
  if (loaded.profile.soulEssenceReceipts.includes(rewardId)) {
    return { ok: true, duplicate: true, profile: loaded.profile, unlockedAchievements: [] };
  }
  let unlockedAchievements = [];
  const result = transactProfile(player, (draft) => {
    if (draft.soulEssenceReceipts.includes(rewardId)) return;
    if (draft.soulEssence >= Number.MAX_SAFE_INTEGER ||
        draft.stats.soulEssenceEarned >= Number.MAX_SAFE_INTEGER) {
      return { ok: false, error: "soul_essence_overflow" };
    }
    draft.soulEssence += 1;
    draft.stats.soulEssenceEarned += 1;
    draft.soulEssenceReceipts.push(rewardId);
    if (draft.soulEssenceReceipts.length > 16) draft.soulEssenceReceipts.splice(0, draft.soulEssenceReceipts.length - 16);
    appendEvent(draft, "soul_essence_earned");
    unlockedAchievements = unlockAchievements(draft);
  });
  if (!result.ok) return result;
  notifyUnlockedAchievements(player, unlockedAchievements);
  return { ok: true, profile: result.profile, unlockedAchievements };
}

export function getPlayerChronicle(player) {
  const loaded = readProfile(player);
  if (!loaded.ok) return loaded;
  const profile = loaded.profile;
  return {
    ok: true,
    summary: {
      rank: profile.rank,
      soulEssence: profile.soulEssence,
      necroticEnergy: profile.necroticEnergy,
      stats: { ...profile.stats },
      unlockedAchievementCount: profile.achievements.length,
      totalAchievementCount: PLAYER_PROFILE_ACHIEVEMENT_IDS.length,
    },
    achievements: PLAYER_ACHIEVEMENTS.map((item) => ({
      ...item,
      unlocked: profile.achievements.includes(item.id),
    })),
    recentEvents: profile.chronicle.slice(-12).reverse().map((id) => ({ id, label: EVENT_LABELS[id] })),
  };
}
