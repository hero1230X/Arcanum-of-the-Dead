import { PLAYER_PROFILE_SCHOOL_IDS, readProfile, transactProfile } from "./player-profile.js";

export const SCHOOL_MASTERY_MAX = 1000;
export const SCHOOL_MASTERY_REWARD_PER_ACTION = 5;

export const MAGIC_SCHOOLS = Object.freeze({
  soulcraft: Object.freeze({ id: "soulcraft", name: "Soulcraft", domain: "Healing, restoration, and soul attunement." }),
  necromancy: Object.freeze({ id: "necromancy", name: "Necromancy", domain: "Raising, sustaining, and shaping the undead." }),
  death_magic: Object.freeze({ id: "death_magic", name: "Death Magic", domain: "Direct harm, execution, and life-drain." }),
  blood_magic: Object.freeze({ id: "blood_magic", name: "Blood Magic", domain: "Life-for-power exchanges and dangerous force." }),
  curses: Object.freeze({ id: "curses", name: "Curses", domain: "Weakening, slowing, and suppressing hostile targets." }),
  dominion: Object.freeze({ id: "dominion", name: "Dominion", domain: "Strengthening and directing your registered legion." }),
});

export const SCHOOL_MASTERY_TIERS = Object.freeze([
  Object.freeze({ id: "novice", name: "Novice", threshold: 0, nextThreshold: 100 }),
  Object.freeze({ id: "adept", name: "Adept", threshold: 100, nextThreshold: 300 }),
  Object.freeze({ id: "expert", name: "Expert", threshold: 300, nextThreshold: 600 }),
  Object.freeze({ id: "master", name: "Master", threshold: 600, nextThreshold: 1000 }),
  Object.freeze({ id: "grandmaster", name: "Grandmaster", threshold: 1000, nextThreshold: null }),
]);

function schoolTier(points) {
  for (let index = SCHOOL_MASTERY_TIERS.length - 1; index >= 0; index -= 1) {
    if (points >= SCHOOL_MASTERY_TIERS[index].threshold) return SCHOOL_MASTERY_TIERS[index];
  }
  return SCHOOL_MASTERY_TIERS[0];
}

export function getSchoolMasteries(player) {
  const loaded = readProfile(player);
  if (!loaded.ok) return loaded;
  const profile = loaded.profile;
  return {
    ok: true,
    schools: PLAYER_PROFILE_SCHOOL_IDS.map((id) => {
      const points = profile.schoolMastery[id];
      const tier = schoolTier(points);
      return {
        ...MAGIC_SCHOOLS[id],
        points,
        tier: tier.name,
        tierId: tier.id,
        nextThreshold: tier.nextThreshold,
        pointsToNext: tier.nextThreshold === null ? 0 : tier.nextThreshold - points,
      };
    }),
  };
}

export function recordSchoolMastery(player, schoolId, amount = SCHOOL_MASTERY_REWARD_PER_ACTION) {
  if (!PLAYER_PROFILE_SCHOOL_IDS.includes(schoolId)) {
    return { ok: false, error: "school_unknown" };
  }
  if (!Number.isSafeInteger(amount) || amount <= 0 || amount > 50) {
    return { ok: false, error: "mastery_amount_invalid" };
  }

  let previousPoints = 0;
  let currentPoints = 0;
  const result = transactProfile(player, (draft) => {
    previousPoints = draft.schoolMastery[schoolId];
    currentPoints = Math.min(SCHOOL_MASTERY_MAX, previousPoints + amount);
    draft.schoolMastery[schoolId] = currentPoints;
  });
  if (!result.ok) return result;

  const previousTier = schoolTier(previousPoints);
  const currentTier = schoolTier(currentPoints);
  const unlockedTier = previousTier.id === currentTier.id ? null : currentTier;
  if (unlockedTier) {
    try {
      player.sendMessage("§5" + MAGIC_SCHOOLS[schoolId].name + " mastery increased: §d" + unlockedTier.name + "§5.");
    } catch {
      // The committed mastery tier remains unlocked if the player disconnects.
    }
  }
  return {
    ok: true,
    schoolId,
    previousPoints,
    points: currentPoints,
    gained: currentPoints - previousPoints,
    tier: currentTier.name,
    tierId: currentTier.id,
    unlockedTier: unlockedTier ? unlockedTier.name : null,
  };
}
