import { applyUndeadVisualRank } from "./undead-visual-rank.js";

export const UNDEAD_PROGRESSION_PROPERTY = "arcanum:undead_progression";
export const UNDEAD_PROGRESSION_SCHEMA_VERSION = 1;
export const MAX_UNDEAD_PROGRESSION_LENGTH = 4096;
export const MAX_UNDEAD_BATTLE_MERIT = 1000;

export const UNDEAD_RANKS = Object.freeze([
  "standard",
  "advanced",
  "elite",
  "champion",
  "legendary",
]);

export const UNDEAD_EVOLUTION_PATHS = Object.freeze([
  "oathbound_bulwark",
  "grave_reaver",
]);

const TIER_PATTERN = /^tier_[1-9][0-9]?$/;
const ALLOWED_NOTIFICATIONS = new Set(["advanced", "elite", "champion", "legendary"]);
const EXPECTED_KEYS = [
  "schemaVersion",
  "baseTier",
  "rank",
  "battleMerit",
  "evolutionPath",
  "pendingNotifications",
];

function hasExactKeys(value, expected) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value).sort();
  const wanted = [...expected].sort();
  return keys.length === wanted.length && keys.every((key, index) => key === wanted[index]);
}

function rankForMerit(merit, evolutionPath) {
  if (merit >= MAX_UNDEAD_BATTLE_MERIT && evolutionPath !== null) return "legendary";
  if (merit >= 650) return "champion";
  if (merit >= 300) return "elite";
  if (merit >= 100) return "advanced";
  return "standard";
}

export function createInitialUndeadProgression(baseTier = "tier_1") {
  return {
    schemaVersion: UNDEAD_PROGRESSION_SCHEMA_VERSION,
    baseTier,
    rank: "standard",
    battleMerit: 0,
    evolutionPath: null,
    pendingNotifications: [],
  };
}

export function validateUndeadProgression(record) {
  if (!hasExactKeys(record, EXPECTED_KEYS)) {
    return { ok: false, error: "undead_progression_shape_invalid" };
  }
  if (record.schemaVersion !== UNDEAD_PROGRESSION_SCHEMA_VERSION) {
    return { ok: false, error: "undead_progression_version_unsupported" };
  }
  if (typeof record.baseTier !== "string" || !TIER_PATTERN.test(record.baseTier)) {
    return { ok: false, error: "undead_progression_tier_invalid" };
  }
  if (!UNDEAD_RANKS.includes(record.rank)) {
    return { ok: false, error: "undead_progression_rank_invalid" };
  }
  if (!Number.isInteger(record.battleMerit) ||
      record.battleMerit < 0 || record.battleMerit > MAX_UNDEAD_BATTLE_MERIT) {
    return { ok: false, error: "undead_progression_merit_invalid" };
  }
  if (record.evolutionPath !== null && !UNDEAD_EVOLUTION_PATHS.includes(record.evolutionPath)) {
    return { ok: false, error: "undead_progression_path_invalid" };
  }
  if (!Array.isArray(record.pendingNotifications) || record.pendingNotifications.length > 4) {
    return { ok: false, error: "undead_progression_notifications_invalid" };
  }

  const seenNotifications = new Set();
  for (const rank of record.pendingNotifications) {
    if (!ALLOWED_NOTIFICATIONS.has(rank) || seenNotifications.has(rank)) {
      return { ok: false, error: "undead_progression_notifications_invalid" };
    }
    seenNotifications.add(rank);
  }

  const expectedRank = rankForMerit(record.battleMerit, record.evolutionPath);
  if (record.rank !== expectedRank) {
    return { ok: false, error: "undead_progression_rank_merit_mismatch" };
  }
  if (record.evolutionPath !== null && record.battleMerit < 650) {
    return { ok: false, error: "undead_progression_path_before_champion" };
  }

  return { ok: true };
}

export function readUndeadProgression(entity) {
  if (!entity || entity.isValid === false ||
      typeof entity.getDynamicProperty !== "function") {
    return { ok: false, error: "undead_progression_entity_invalid" };
  }

  let stored;
  try {
    stored = entity.getDynamicProperty(UNDEAD_PROGRESSION_PROPERTY);
  } catch {
    return { ok: false, error: "undead_progression_read_failed" };
  }

  if (stored === undefined) {
    return { ok: false, error: "undead_progression_missing" };
  }
  if (typeof stored !== "string" || stored.length > MAX_UNDEAD_PROGRESSION_LENGTH) {
    return { ok: false, error: "undead_progression_storage_invalid" };
  }

  let record;
  try {
    record = JSON.parse(stored);
  } catch {
    return { ok: false, error: "undead_progression_json_invalid" };
  }

  const validation = validateUndeadProgression(record);
  return validation.ok
    ? { ok: true, progression: record, created: false }
    : validation;
}

export function writeUndeadProgression(entity, record) {
  if (!entity || entity.isValid === false ||
      typeof entity.setDynamicProperty !== "function" ||
      typeof entity.getDynamicProperty !== "function") {
    return { ok: false, error: "undead_progression_entity_invalid" };
  }

  const validation = validateUndeadProgression(record);
  if (!validation.ok) return validation;

  let serialized;
  try {
    serialized = JSON.stringify(record);
  } catch {
    return { ok: false, error: "undead_progression_serialize_failed" };
  }
  if (serialized.length > MAX_UNDEAD_PROGRESSION_LENGTH) {
    return { ok: false, error: "undead_progression_size_limit" };
  }

  try {
    entity.setDynamicProperty(UNDEAD_PROGRESSION_PROPERTY, serialized);
    const saved = entity.getDynamicProperty(UNDEAD_PROGRESSION_PROPERTY);
    if (saved !== serialized) {
      return { ok: false, error: "undead_progression_write_verification_failed" };
    }
  } catch {
    return { ok: false, error: "undead_progression_write_failed" };
  }

  return { ok: true, progression: record };
}

export function selectUndeadEvolution(entity, evolutionPath) {
  if (!UNDEAD_EVOLUTION_PATHS.includes(evolutionPath)) return { ok: false, error: "undead_progression_path_invalid" };
  const loaded = readUndeadProgression(entity);
  if (!loaded.ok) return loaded;
  if (loaded.progression.battleMerit < 650) return { ok: false, error: "undead_progression_champion_required" };
  if (loaded.progression.evolutionPath !== null) return { ok: false, error: "undead_progression_evolution_already_selected" };
  const nextRank = loaded.progression.battleMerit >= MAX_UNDEAD_BATTLE_MERIT ? "legendary" : "champion";
  const pendingNotifications = [...loaded.progression.pendingNotifications];
  if (nextRank === "legendary" && !pendingNotifications.includes("legendary")) pendingNotifications.push("legendary");
  const updated = { ...loaded.progression, evolutionPath, rank: nextRank, pendingNotifications };
  const saved = writeUndeadProgression(entity, updated);
  if (!saved.ok) return saved;
  const visualSync = applyUndeadVisualRank(entity, updated.rank, updated.evolutionPath);
  return { ok: true, progression: updated, visualSync };
}

export function initializeUndeadProgression(entity, baseTier = "tier_1") {
  const existing = readUndeadProgression(entity);
  if (existing.ok) return existing;
  if (existing.error !== "undead_progression_missing") return existing;

  const initial = createInitialUndeadProgression(baseTier);
  const saved = writeUndeadProgression(entity, initial);
  return saved.ok
    ? { ok: true, progression: initial, created: true }
    : saved;
}
