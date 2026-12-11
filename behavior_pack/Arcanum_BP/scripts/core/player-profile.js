const PROFILE_PROPERTY = "arcanum:player_profile";
const PROFILE_SCHEMA_VERSION = 1;
const MAX_PROFILE_BYTES = 2048;
const MAX_RESOURCE_BALANCE = Number.MAX_SAFE_INTEGER;
const RESOURCE_FIELDS = new Set(["soulEssence", "necroticEnergy"]);
const RANKS = Object.freeze([
  "initiate",
  "gravecaller",
  "necromancer",
  "deathweaver",
  "lich_lord",
  "death_sovereign",
]);

export function createDefaultProfile() {
  return {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    soulEssence: 0,
    necroticEnergy: 50,
    rank: RANKS[0],
  };
}

export function validateProfile(profile) {
  if (profile === null || typeof profile !== "object" || Array.isArray(profile)) {
    return { ok: false, error: "profile_not_object" };
  }

  const keys = Object.keys(profile).sort();
  const expected = ["necroticEnergy", "rank", "schemaVersion", "soulEssence"];
  if (keys.length !== expected.length || keys.some((key, index) => key !== expected[index])) {
    return { ok: false, error: "profile_fields_invalid" };
  }
  if (profile.schemaVersion !== PROFILE_SCHEMA_VERSION) {
    return { ok: false, error: "profile_version_unsupported" };
  }
  for (const field of RESOURCE_FIELDS) {
    const value = profile[field];
    if (!Number.isSafeInteger(value) || value < 0 || value > MAX_RESOURCE_BALANCE) {
      return { ok: false, error: "profile_resource_invalid" };
    }
  }
  if (!RANKS.includes(profile.rank)) {
    return { ok: false, error: "profile_rank_invalid" };
  }
  return { ok: true };
}

export function writeProfile(player, profile) {
  const validation = validateProfile(profile);
  if (!validation.ok) return validation;

  let serialized;
  try {
    serialized = JSON.stringify(profile);
    if (typeof serialized !== "string" || serialized.length > MAX_PROFILE_BYTES) {
      return { ok: false, error: "profile_size_invalid" };
    }
    player.setDynamicProperty(PROFILE_PROPERTY, serialized);
  } catch {
    return { ok: false, error: "profile_write_failed" };
  }
  return { ok: true };
}

export function readProfile(player) {
  let stored;
  try {
    stored = player.getDynamicProperty(PROFILE_PROPERTY);
  } catch {
    return { ok: false, error: "profile_read_failed" };
  }

  if (stored === undefined) {
    const profile = createDefaultProfile();
    const saved = writeProfile(player, profile);
    return saved.ok ? { ok: true, profile, created: true } : saved;
  }
  if (typeof stored !== "string" || stored.length > MAX_PROFILE_BYTES) {
    return { ok: false, error: "profile_storage_invalid" };
  }

  let profile;
  try {
    profile = JSON.parse(stored);
  } catch {
    return { ok: false, error: "profile_json_invalid" };
  }
  const validation = validateProfile(profile);
  return validation.ok ? { ok: true, profile, created: false } : validation;
}

export function transactProfile(player, mutate) {
  if (typeof mutate !== "function") return { ok: false, error: "mutation_invalid" };

  const loaded = readProfile(player);
  if (!loaded.ok) return loaded;

  const draft = { ...loaded.profile };
  try {
    const outcome = mutate(draft);
    if (outcome && outcome.ok === false && typeof outcome.error === "string") {
      return outcome;
    }
  } catch {
    return { ok: false, error: "mutation_failed" };
  }

  const validation = validateProfile(draft);
  if (!validation.ok) return validation;
  const saved = writeProfile(player, draft);
  return saved.ok ? { ok: true, profile: draft } : saved;
}

export const PLAYER_PROFILE_RANKS = RANKS;
