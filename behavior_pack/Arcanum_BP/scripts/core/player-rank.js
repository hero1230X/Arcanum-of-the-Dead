import { PLAYER_PROFILE_RANKS, readProfile, transactProfile } from "./player-profile.js";

export const PLAYER_RANK_REQUIREMENTS = Object.freeze({
  initiate: Object.freeze({ next: "gravecaller", label: "Gravecaller", soulEssenceEarned: 3, totalMastery: 100, minimumSchools: 1, schoolThreshold: 100, warriorsRaised: 1 }),
  gravecaller: Object.freeze({ next: "necromancer", label: "Necromancer", soulEssenceEarned: 10, totalMastery: 300, minimumSchools: 2, schoolThreshold: 100, warriorsRaised: 3 }),
  necromancer: Object.freeze({ next: "deathweaver", label: "Deathweaver", soulEssenceEarned: 25, totalMastery: 600, minimumSchools: 2, schoolThreshold: 200, soulDrainsCast: 25 }),
  deathweaver: Object.freeze({ next: "lich_lord", label: "Lich Lord", soulEssenceEarned: 50, totalMastery: 1200, minimumSchools: 3, schoolThreshold: 300, championPathsChosen: 1 }),
  lich_lord: Object.freeze({ next: "death_sovereign", label: "Death Sovereign", soulEssenceEarned: 100, totalMastery: 2000, minimumSchools: 4, schoolThreshold: 400, championPathsChosen: 3 }),
});

function summarize(profile, threshold) {
  const mastery = Object.values(profile.schoolMastery);
  return {
    totalMastery: mastery.reduce((sum, value) => sum + value, 0),
    qualifiedSchools: mastery.filter((value) => value >= threshold).length,
  };
}

export function getPlayerRankProgress(player) {
  const loaded = readProfile(player);
  if (!loaded.ok) return loaded;
  const rank = loaded.profile.rank;
  const requirement = PLAYER_RANK_REQUIREMENTS[rank];
  if (!requirement) return { ok: true, rank, maxRank: true, eligible: false, requirement: null, missing: [] };

  const summary = summarize(loaded.profile, requirement.schoolThreshold);
  const checks = [
    ["soulEssenceEarned", "Lifetime Soul Essence earned", loaded.profile.stats.soulEssenceEarned, requirement.soulEssenceEarned],
    ["totalMastery", "Combined school mastery", summary.totalMastery, requirement.totalMastery],
    ["minimumSchools", "Schools at " + requirement.schoolThreshold + " mastery", summary.qualifiedSchools, requirement.minimumSchools],
  ];
  for (const field of ["warriorsRaised", "soulDrainsCast", "championPathsChosen"]) {
    if (requirement[field] === undefined) continue;
    const statField = field === "warriorsRaised" ? "skeletonWarriorsRaised" : field;
    const label = field === "warriorsRaised" ? "Skeleton Warriors raised"
      : field === "soulDrainsCast" ? "Successful Soul Drain casts" : "Champion paths chosen";
    checks.push([field, label, loaded.profile.stats[statField], requirement[field]]);
  }
  const missing = checks
    .filter(([, , current, needed]) => current < needed)
    .map(([id, label, current, needed]) => ({ id, label, current, needed, remaining: needed - current }));
  return {
    ok: true, rank, maxRank: false, nextRank: requirement.next, nextRankName: requirement.label,
    eligible: missing.length === 0, totalMastery: summary.totalMastery,
    qualifiedSchools: summary.qualifiedSchools, schoolThreshold: requirement.schoolThreshold,
    missing, requirement,
  };
}

export function promotePlayerByMerit(player) {
  const progress = getPlayerRankProgress(player);
  if (!progress.ok) return progress;
  if (progress.maxRank) return { ok: false, error: "rank_maximum_reached" };
  if (!progress.eligible) return { ok: false, error: "rank_requirements_unmet", missing: progress.missing };
  const currentIndex = PLAYER_PROFILE_RANKS.indexOf(progress.rank);
  if (PLAYER_PROFILE_RANKS[currentIndex + 1] !== progress.nextRank) {
    return { ok: false, error: "rank_transition_invalid" };
  }
  const result = transactProfile(player, (draft) => {
    if (draft.rank !== progress.rank) return { ok: false, error: "rank_changed" };
    draft.rank = progress.nextRank;
  });
  if (!result.ok) return result;
  try { player.sendMessage("§5Your necromantic standing has ascended: §d" + progress.nextRankName + "§5."); }
  catch { /* The rank transition is already committed. */ }
  return { ok: true, previousRank: progress.rank, rank: progress.nextRank, rankName: progress.nextRankName };
}
