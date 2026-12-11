import { PLAYER_PROFILE_RANKS, readProfile } from "./player-profile.js";

const ACTIVE_TITLE_PROPERTY = "arcanum:active_title";
export const DEFAULT_PLAYER_TITLE = "veil_initiate";

export const PLAYER_TITLES = Object.freeze([
  Object.freeze({ id: "veil_initiate", name: "Initiate of the Veil", description: "Your first oath to the hidden arts.", unlock: "Begin your necromantic journey." }),
  Object.freeze({ id: "soulkeeper", name: "Soulkeeper", description: "A keeper of gathered essence.", unlock: "Earn 50 Soul Essence over your adventures.", achievement: "fifty_souls" }),
  Object.freeze({ id: "siphon_adept", name: "Adept of the Siphon", description: "A practiced hand in the art of life-drain.", unlock: "Successfully cast Soul Drain 25 times.", achievement: "adept_drainer" }),
  Object.freeze({ id: "grave_commander", name: "Grave Commander", description: "A proven steward of the legion.", unlock: "Raise three Skeleton Warriors over time.", achievement: "triumvirate" }),
  Object.freeze({ id: "oathkeeper", name: "Oathkeeper", description: "One who has chosen a Champion's path.", unlock: "Choose a permanent Champion evolution.", achievement: "champion_path" }),
  Object.freeze({ id: "deathweaver", name: "Deathweaver", description: "A master of the deeper necromantic disciplines.", unlock: "Attain Deathweaver rank or higher.", rank: "deathweaver" }),
  Object.freeze({ id: "lich_lord", name: "Lich Lord", description: "A sovereign will beyond mortal fear.", unlock: "Attain Lich Lord rank or higher.", rank: "lich_lord" }),
  Object.freeze({ id: "eternal_sovereign", name: "Eternal Sovereign", description: "The final authority over death's dominion.", unlock: "Attain Death Sovereign rank.", rank: "death_sovereign" }),
]);

function unlockTitle(profile, title) {
  if (title.achievement) return profile.achievements.includes(title.achievement);
  if (title.rank) return PLAYER_PROFILE_RANKS.indexOf(profile.rank) >= PLAYER_PROFILE_RANKS.indexOf(title.rank);
  return title.id === DEFAULT_PLAYER_TITLE;
}

export function getPlayerTitles(player) {
  const loaded = readProfile(player);
  if (!loaded.ok) return loaded;
  return {
    ok: true,
    titles: PLAYER_TITLES.map((title) => ({ ...title, unlocked: unlockTitle(loaded.profile, title) })),
  };
}

export function getActivePlayerTitle(player) {
  const available = getPlayerTitles(player);
  if (!available.ok) return available;
  let stored;
  try { stored = player.getDynamicProperty(ACTIVE_TITLE_PROPERTY); }
  catch { return { ok: false, error: "player_title_read_failed" }; }
  const activeId = stored === undefined ? DEFAULT_PLAYER_TITLE : stored;
  if (typeof activeId !== "string") return { ok: false, error: "player_title_value_invalid" };
  const title = available.titles.find((entry) => entry.id === activeId);
  if (!title || !title.unlocked) return { ok: false, error: "player_title_not_unlocked" };
  return { ok: true, title, activeId };
}

export function setActivePlayerTitle(player, titleId) {
  if (typeof titleId !== "string" || !PLAYER_TITLES.some((title) => title.id === titleId)) {
    return { ok: false, error: "player_title_unknown" };
  }
  const available = getPlayerTitles(player);
  if (!available.ok) return available;
  const title = available.titles.find((entry) => entry.id === titleId);
  if (!title || !title.unlocked) return { ok: false, error: "player_title_not_unlocked" };
  try { player.setDynamicProperty(ACTIVE_TITLE_PROPERTY, titleId); }
  catch { return { ok: false, error: "player_title_write_failed" }; }
  return { ok: true, title };
}
