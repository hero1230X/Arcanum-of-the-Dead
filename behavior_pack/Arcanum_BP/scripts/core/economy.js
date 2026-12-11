import { PLAYER_PROFILE_RANKS, transactProfile, readProfile } from "./player-profile.js";

const RESOURCE_RULES = Object.freeze({
  soul_essence: Object.freeze({ field: "soulEssence", cap: null }),
  necrotic_energy: Object.freeze({ field: "necroticEnergy", cap: 100 }),
});

export const RESOURCE_CAPS = Object.freeze({
  soul_essence: null,
  necrotic_energy: 100,
});

export function adjustResource(player, resource, amount, operation) {
  if (typeof resource !== "string" || !Object.prototype.hasOwnProperty.call(RESOURCE_RULES, resource)) {
    return { ok: false, error: "resource_unknown" };
  }
  const rule = RESOURCE_RULES[resource];
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    return { ok: false, error: "amount_invalid" };
  }
  if (operation !== "credit" && operation !== "spend") {
    return { ok: false, error: "operation_invalid" };
  }

  return transactProfile(player, (draft) => {
    const current = draft[rule.field];
    if (operation === "spend") {
      if (current < amount) return { ok: false, error: "insufficient_resource" };
      draft[rule.field] = current - amount;
      return;
    }

    if (rule.cap === null) {
      if (current > Number.MAX_SAFE_INTEGER - amount) {
        return { ok: false, error: "resource_overflow" };
      }
      draft[rule.field] = current + amount;
      return;
    }

    const remainingCapacity = Math.max(0, rule.cap - current);
    draft[rule.field] = amount >= remainingCapacity ? rule.cap : current + amount;
  });
}

export function promotePlayer(player, targetRank) {
  const current = readProfile(player);
  if (!current.ok) return current;

  const currentIndex = PLAYER_PROFILE_RANKS.indexOf(current.profile.rank);
  const targetIndex = PLAYER_PROFILE_RANKS.indexOf(targetRank);
  if (targetIndex !== currentIndex + 1) {
    return { ok: false, error: "rank_transition_invalid" };
  }

  return transactProfile(player, (draft) => {
    draft.rank = targetRank;
  });
}

export function getPlayerProgress(player) {
  const loaded = readProfile(player);
  if (!loaded.ok) return loaded;
  return {
    ok: true,
    progress: {
      rank: loaded.profile.rank,
      soulEssence: loaded.profile.soulEssence,
      necroticEnergy: loaded.profile.necroticEnergy,
    },
  };
}
