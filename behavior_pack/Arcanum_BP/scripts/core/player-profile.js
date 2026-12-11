const PROFILE_PROPERTY = "arcanum:player_profile";
const PROFILE_SCHEMA_VERSION = 4;
const MAX_PROFILE_BYTES = 2048;
const MAX_RESOURCE_BALANCE = Number.MAX_SAFE_INTEGER;
const RESOURCE_FIELDS = new Set(["soulEssence", "necroticEnergy"]);
const RANKS = Object.freeze(["initiate", "gravecaller", "necromancer", "deathweaver", "lich_lord", "death_sovereign"]);

export const PLAYER_PROFILE_ACHIEVEMENT_IDS = Object.freeze([
  "essence_awakening", "tenfold_tithe", "fifty_souls", "first_soul_drain",
  "adept_drainer", "first_vanguard", "triumvirate", "champion_path",
]);
export const PLAYER_PROFILE_EVENT_IDS = Object.freeze([
  "soul_essence_earned", "soul_drain_cast", "skeleton_warrior_raised", "champion_path_chosen",
]);
export const PLAYER_PROFILE_SCHOOL_IDS = Object.freeze([
  "soulcraft", "necromancy", "death_magic", "blood_magic", "curses", "dominion",
]);

const ACHIEVEMENT_IDS = new Set(PLAYER_PROFILE_ACHIEVEMENT_IDS);
const EVENT_IDS = new Set(PLAYER_PROFILE_EVENT_IDS);
const STAT_FIELDS = Object.freeze(["soulEssenceEarned", "soulDrainsCast", "skeletonWarriorsRaised", "championPathsChosen"]);
const LEGACY_V1_KEYS = Object.freeze(["necroticEnergy", "rank", "schemaVersion", "soulEssence"]);
const LEGACY_V2_KEYS = Object.freeze([
  "achievements", "chronicle", "necroticEnergy", "rank", "schemaVersion", "soulEssence", "stats",
]);
const LEGACY_V3_KEYS = Object.freeze([
  "achievements", "chronicle", "necroticEnergy", "rank", "schemaVersion",
  "schoolMastery", "soulEssence", "stats",
]);
const MAX_SOUL_ESSENCE_RECEIPTS = 16;

function defaultStats() {
  return { soulEssenceEarned: 0, soulDrainsCast: 0, skeletonWarriorsRaised: 0, championPathsChosen: 0 };
}

export function createDefaultSchoolMastery() {
  return Object.fromEntries(PLAYER_PROFILE_SCHOOL_IDS.map((school) => [school, 0]));
}

export function createDefaultProfile() {
  return {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    soulEssence: 0,
    necroticEnergy: 50,
    rank: RANKS[0],
    stats: defaultStats(),
    achievements: [],
    chronicle: [],
    schoolMastery: createDefaultSchoolMastery(),
    soulEssenceReceipts: [],
  };
}

function hasExactKeys(value, expected) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value).sort();
  const expectedKeys = [...expected].sort();
  return keys.length === expectedKeys.length && keys.every((key, index) => key === expectedKeys[index]);
}

function validateLegacyV1(profile) {
  if (!hasExactKeys(profile, LEGACY_V1_KEYS)) return { ok: false, error: "profile_fields_invalid" };
  if (profile.schemaVersion !== 1) return { ok: false, error: "profile_version_unsupported" };
  for (const field of RESOURCE_FIELDS) {
    if (!Number.isSafeInteger(profile[field]) || profile[field] < 0 || profile[field] > MAX_RESOURCE_BALANCE) {
      return { ok: false, error: "profile_resource_invalid" };
    }
  }
  if (!RANKS.includes(profile.rank)) return { ok: false, error: "profile_rank_invalid" };
  return { ok: true };
}

function migrateV1(profile) {
  const valid = validateLegacyV1(profile);
  if (!valid.ok) return valid;
  return {
    ok: true,
    profile: {
      ...createDefaultProfile(),
      soulEssence: profile.soulEssence,
      necroticEnergy: profile.necroticEnergy,
      rank: profile.rank,
    },
  };
}

function migrateV2(profile) {
  if (!hasExactKeys(profile, LEGACY_V2_KEYS)) return { ok: false, error: "profile_fields_invalid" };
  if (profile.schemaVersion !== 2) return { ok: false, error: "profile_version_unsupported" };
  const migrated = {
    ...profile,
    schemaVersion: PROFILE_SCHEMA_VERSION,
    schoolMastery: createDefaultSchoolMastery(),
    soulEssenceReceipts: [],
  };
  const validation = validateProfile(migrated);
  return validation.ok ? { ok: true, profile: migrated } : validation;
}

function migrateV3(profile) {
  if (!hasExactKeys(profile, LEGACY_V3_KEYS)) return { ok: false, error: "profile_fields_invalid" };
  if (profile.schemaVersion !== 3) return { ok: false, error: "profile_version_unsupported" };
  const migrated = { ...profile, schemaVersion: PROFILE_SCHEMA_VERSION, soulEssenceReceipts: [] };
  const validation = validateProfile(migrated);
  return validation.ok ? { ok: true, profile: migrated } : validation;
}

export function validateProfile(profile) {
  if (!hasExactKeys(profile, [
    "achievements", "chronicle", "necroticEnergy", "rank", "schemaVersion",
    "schoolMastery", "soulEssence", "soulEssenceReceipts", "stats",
  ])) {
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
  if (!RANKS.includes(profile.rank)) return { ok: false, error: "profile_rank_invalid" };

  if (!hasExactKeys(profile.stats, STAT_FIELDS)) return { ok: false, error: "profile_stats_invalid" };
  for (const field of STAT_FIELDS) {
    const value = profile.stats[field];
    if (!Number.isSafeInteger(value) || value < 0 || value > MAX_RESOURCE_BALANCE) {
      return { ok: false, error: "profile_stats_invalid" };
    }
  }

  if (!Array.isArray(profile.achievements) || profile.achievements.length > PLAYER_PROFILE_ACHIEVEMENT_IDS.length) {
    return { ok: false, error: "profile_achievements_invalid" };
  }
  const seen = new Set();
  for (const id of profile.achievements) {
    if (typeof id !== "string" || !ACHIEVEMENT_IDS.has(id) || seen.has(id)) {
      return { ok: false, error: "profile_achievements_invalid" };
    }
    seen.add(id);
  }

  if (!Array.isArray(profile.chronicle) || profile.chronicle.length > 32 ||
      profile.chronicle.some((id) => typeof id !== "string" || !EVENT_IDS.has(id))) {
    return { ok: false, error: "profile_chronicle_invalid" };
  }

  if (!Array.isArray(profile.soulEssenceReceipts) || profile.soulEssenceReceipts.length > MAX_SOUL_ESSENCE_RECEIPTS) {
    return { ok: false, error: "profile_soul_essence_receipts_invalid" };
  }
  const receiptIds = new Set();
  for (const id of profile.soulEssenceReceipts) {
    if (typeof id !== "string" || id.length === 0 || id.length > 64 || receiptIds.has(id)) {
      return { ok: false, error: "profile_soul_essence_receipts_invalid" };
    }
    receiptIds.add(id);
  }

  if (!hasExactKeys(profile.schoolMastery, PLAYER_PROFILE_SCHOOL_IDS)) {
    return { ok: false, error: "profile_school_mastery_invalid" };
  }
  for (const school of PLAYER_PROFILE_SCHOOL_IDS) {
    const value = profile.schoolMastery[school];
    if (!Number.isSafeInteger(value) || value < 0 || value > 1000) {
      return { ok: false, error: "profile_school_mastery_invalid" };
    }
  }
  return { ok: true };
}

export function writeProfile(player, profile) {
  const validation = validateProfile(profile);
  if (!validation.ok) return validation;
  try {
    const serialized = JSON.stringify(profile);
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
  try { stored = player.getDynamicProperty(PROFILE_PROPERTY); }
  catch { return { ok: false, error: "profile_read_failed" }; }

  if (stored === undefined) {
    const profile = createDefaultProfile();
    const saved = writeProfile(player, profile);
    return saved.ok ? { ok: true, profile, created: true, migrated: false } : saved;
  }
  if (typeof stored !== "string" || stored.length > MAX_PROFILE_BYTES) {
    return { ok: false, error: "profile_storage_invalid" };
  }

  let profile;
  try { profile = JSON.parse(stored); }
  catch { return { ok: false, error: "profile_json_invalid" }; }

  if (profile && typeof profile === "object" && profile.schemaVersion === 1) {
    const migration = migrateV1(profile);
    if (!migration.ok) return migration;
    const saved = writeProfile(player, migration.profile);
    return saved.ok ? { ok: true, profile: migration.profile, created: false, migrated: true } : saved;
  }
  if (profile && typeof profile === "object" && profile.schemaVersion === 2) {
    const migration = migrateV2(profile);
    if (!migration.ok) return migration;
    const saved = writeProfile(player, migration.profile);
    return saved.ok ? { ok: true, profile: migration.profile, created: false, migrated: true } : saved;
  }

  if (profile && typeof profile === "object" && profile.schemaVersion === 3) {
    const migration = migrateV3(profile);
    if (!migration.ok) return migration;
    const saved = writeProfile(player, migration.profile);
    return saved.ok ? { ok: true, profile: migration.profile, created: false, migrated: true } : saved;
  }

  const validation = validateProfile(profile);
  return validation.ok
    ? { ok: true, profile, created: false, migrated: false }
    : validation;
}

export function transactProfile(player, mutate) {
  if (typeof mutate !== "function") return { ok: false, error: "mutation_invalid" };
  const loaded = readProfile(player);
  if (!loaded.ok) return loaded;
  const draft = {
    ...loaded.profile,
    stats: { ...loaded.profile.stats },
    achievements: [...loaded.profile.achievements],
    chronicle: [...loaded.profile.chronicle],
    schoolMastery: { ...loaded.profile.schoolMastery },
    soulEssenceReceipts: [...loaded.profile.soulEssenceReceipts],
  };
  try {
    const outcome = mutate(draft);
    if (outcome && outcome.ok === false && typeof outcome.error === "string") return outcome;
  } catch {
    return { ok: false, error: "mutation_failed" };
  }
  const validation = validateProfile(draft);
  if (!validation.ok) return validation;
  const saved = writeProfile(player, draft);
  return saved.ok ? { ok: true, profile: draft } : saved;
}

export const PLAYER_PROFILE_RANKS = RANKS;
