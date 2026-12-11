import { validateUndeadProgression } from "./undead-progression.js";

const MEMORIAL_PROPERTY = "arcanum:army_memorial";
const MEMORIAL_SCHEMA_VERSION = 1;
const MAX_MEMORIAL_BYTES = 32768;
export const MAX_MEMORIAL_RECORDS = 64;
export const ARMY_MEMORIAL_RESURRECTION_PROPERTY = "arcanum:memorial_record_id";
const DIMENSIONS = new Set(["overworld", "nether", "the_end"]);
const RANKS = new Set(["standard", "advanced", "elite", "champion", "legendary"]);
const PATHS = new Set(["oathbound_bulwark", "grave_reaver"]);

function hasExactKeys(value, expected) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value).sort();
  const wanted = [...expected].sort();
  return keys.length === wanted.length && keys.every((key, index) => key === wanted[index]);
}

export function createEmptyArmyMemorial() {
  return { schemaVersion: MEMORIAL_SCHEMA_VERSION, records: [] };
}

function validateMemorialRecord(record) {
  if (!hasExactKeys(record, [
    "recordId", "ownerId", "name", "baseTier", "rank", "battleMerit",
    "evolutionPath", "pendingNotifications", "deathDimension", "deathLocation",
    "deathTick", "resurrectionEntityId",
  ])) return { ok: false, error: "army_memorial_record_shape_invalid" };
  if (typeof record.recordId !== "string" || record.recordId.length < 1 || record.recordId.length > 128 ||
      typeof record.ownerId !== "string" || record.ownerId.length < 1 || record.ownerId.length > 128 ||
      typeof record.name !== "string" || record.name.length < 1 || record.name.length > 64 ||
      typeof record.baseTier !== "string" || !/^tier_[1-9][0-9]?$/.test(record.baseTier) ||
      !RANKS.has(record.rank) ||
      !Number.isInteger(record.battleMerit) || record.battleMerit < 0 || record.battleMerit > 1000 ||
      (record.evolutionPath !== null && !PATHS.has(record.evolutionPath)) ||
      !Array.isArray(record.pendingNotifications) || record.pendingNotifications.length > 4 ||
      record.pendingNotifications.some((rank) => !["advanced", "elite", "champion", "legendary"].includes(rank)) ||
      !DIMENSIONS.has(record.deathDimension) ||
      !Number.isSafeInteger(record.deathTick) || record.deathTick < 0 ||
      (record.resurrectionEntityId !== null &&
        (typeof record.resurrectionEntityId !== "string" || record.resurrectionEntityId.length < 1 || record.resurrectionEntityId.length > 128))) {
    return { ok: false, error: "army_memorial_record_invalid" };
  }
  if (!hasExactKeys(record.deathLocation, ["x", "y", "z"]) ||
      !["x", "y", "z"].every((key) => Number.isFinite(record.deathLocation[key]) &&
        Math.abs(record.deathLocation[key]) <= 30000000)) {
    return { ok: false, error: "army_memorial_location_invalid" };
  }
  const progressionValidation = validateUndeadProgression({
    schemaVersion: 1,
    baseTier: record.baseTier,
    rank: record.rank,
    battleMerit: record.battleMerit,
    evolutionPath: record.evolutionPath,
    pendingNotifications: record.pendingNotifications,
  });
  if (!progressionValidation.ok) return { ok: false, error: "army_memorial_progression_invalid" };
  if (record.rank === "legendary" && (record.battleMerit !== 1000 || record.evolutionPath === null)) {
    return { ok: false, error: "army_memorial_progression_invalid" };
  }
  if (record.evolutionPath !== null && record.battleMerit < 650) {
    return { ok: false, error: "army_memorial_progression_invalid" };
  }
  return { ok: true };
}

export function validateArmyMemorial(memorial) {
  if (!hasExactKeys(memorial, ["schemaVersion", "records"])) {
    return { ok: false, error: "army_memorial_shape_invalid" };
  }
  if (memorial.schemaVersion !== MEMORIAL_SCHEMA_VERSION) {
    return { ok: false, error: "army_memorial_version_unsupported" };
  }
  if (!Array.isArray(memorial.records) || memorial.records.length > MAX_MEMORIAL_RECORDS) {
    return { ok: false, error: "army_memorial_size_invalid" };
  }
  const seen = new Set();
  for (const record of memorial.records) {
    const valid = validateMemorialRecord(record);
    if (!valid.ok) return valid;
    if (seen.has(record.recordId)) return { ok: false, error: "army_memorial_duplicate_record" };
    seen.add(record.recordId);
  }
  return { ok: true };
}

export function readArmyMemorial(world) {
  let stored;
  try { stored = world.getDynamicProperty(MEMORIAL_PROPERTY); }
  catch { return { ok: false, error: "army_memorial_read_failed" }; }
  if (stored === undefined) return { ok: true, memorial: createEmptyArmyMemorial(), created: true };
  if (typeof stored !== "string" || stored.length > MAX_MEMORIAL_BYTES) {
    return { ok: false, error: "army_memorial_storage_invalid" };
  }
  let memorial;
  try { memorial = JSON.parse(stored); }
  catch { return { ok: false, error: "army_memorial_json_invalid" }; }
  const valid = validateArmyMemorial(memorial);
  return valid.ok ? { ok: true, memorial, created: false } : valid;
}

function writeArmyMemorial(world, memorial) {
  const valid = validateArmyMemorial(memorial);
  if (!valid.ok) return valid;
  let serialized;
  try {
    serialized = JSON.stringify(memorial);
    if (serialized.length > MAX_MEMORIAL_BYTES) return { ok: false, error: "army_memorial_size_limit" };
    world.setDynamicProperty(MEMORIAL_PROPERTY, serialized);
    if (world.getDynamicProperty(MEMORIAL_PROPERTY) !== serialized) {
      return { ok: false, error: "army_memorial_write_verification_failed" };
    }
  } catch { return { ok: false, error: "army_memorial_write_failed" }; }
  return { ok: true };
}

function createMemorialSnapshot(world, entity, ownerId, progression, recordId = entity.id) {
  let deathTick = 0;
  try {
    const tick = world.getAbsoluteTime();
    if (Number.isSafeInteger(tick) && tick >= 0) deathTick = tick;
  } catch { /* A zero timestamp preserves the record without inventing world time. */ }
  let dimension = "overworld";
  try {
    const dimensionId = typeof entity.dimension?.id === "string"
      ? entity.dimension.id.split(":").pop()
      : undefined;
    if (DIMENSIONS.has(dimensionId)) dimension = dimensionId;
  } catch { /* Keep the safe fallback dimension. */ }
  let location = { x: 0, y: 64, z: 0 };
  try {
    const p = entity.location;
    if (p && ["x", "y", "z"].every((key) => Number.isFinite(p[key]) && Math.abs(p[key]) <= 30000000)) {
      location = { x: Math.floor(p.x), y: Math.floor(p.y), z: Math.floor(p.z) };
    }
  } catch { /* Keep the safe fallback location. */ }
  let name = "Skeleton Warrior";
  try {
    if (typeof entity.nameTag === "string" && entity.nameTag.trim()) name = entity.nameTag.trim().slice(0, 64);
  } catch { /* Keep the default name. */ }
  return {
    recordId,
    ownerId,
    name,
    baseTier: progression.baseTier,
    rank: progression.rank,
    battleMerit: progression.battleMerit,
    evolutionPath: progression.evolutionPath,
    pendingNotifications: [...progression.pendingNotifications],
    deathDimension: dimension,
    deathLocation: location,
    deathTick,
    resurrectionEntityId: null,
  };
}

export function recordArmyDeath(world, entity, ownerId, progression) {
  if (!entity || typeof entity.id !== "string" || typeof ownerId !== "string" ||
      !progression || !RANKS.has(progression.rank)) {
    return { ok: false, error: "army_memorial_input_invalid" };
  }
  const loaded = readArmyMemorial(world);
  if (!loaded.ok) return loaded;
  if (loaded.memorial.records.some((record) => record.recordId === entity.id)) {
    return { ok: true, recorded: false, duplicate: true };
  }
  const record = createMemorialSnapshot(world, entity, ownerId, progression);
  const valid = validateMemorialRecord(record);
  if (!valid.ok) return valid;
  const records = [...loaded.memorial.records, record]
    .sort((a, b) => a.deathTick - b.deathTick);
  while (records.length > MAX_MEMORIAL_RECORDS) records.shift();
  const saved = writeArmyMemorial(world, { schemaVersion: MEMORIAL_SCHEMA_VERSION, records });
  return saved.ok ? { ok: true, recorded: true, record } : saved;
}

export function refreshArmyMemorialRecord(world, ownerId, recordId, entity, progression) {
  if (typeof ownerId !== "string" || typeof recordId !== "string" ||
      !entity || typeof entity.id !== "string" || !progression) {
    return { ok: false, error: "army_memorial_refresh_input_invalid" };
  }
  const loaded = readArmyMemorial(world);
  if (!loaded.ok) return loaded;
  const index = loaded.memorial.records.findIndex((record) =>
    record.recordId === recordId && record.ownerId === ownerId
  );
  if (index < 0) return { ok: false, error: "army_memorial_record_not_found" };
  const refreshed = createMemorialSnapshot(world, entity, ownerId, progression, recordId);
  const valid = validateMemorialRecord(refreshed);
  if (!valid.ok) return valid;
  const records = [...loaded.memorial.records];
  records[index] = refreshed;
  const saved = writeArmyMemorial(world, { schemaVersion: MEMORIAL_SCHEMA_VERSION, records });
  return saved.ok ? { ok: true, refreshed: true, record: refreshed } : saved;
}

export function listArmyMemorialRecords(world, ownerId) {
  if (typeof ownerId !== "string" || ownerId.length < 1 || ownerId.length > 128) {
    return { ok: false, error: "army_memorial_owner_invalid" };
  }
  const loaded = readArmyMemorial(world);
  if (!loaded.ok) return loaded;
  return {
    ok: true,
    records: loaded.memorial.records
      .filter((record) => record.ownerId === ownerId)
      .sort((a, b) => b.deathTick - a.deathTick),
  };
}

export function getArmyMemorialRecord(world, ownerId, recordId) {
  if (typeof ownerId !== "string" || typeof recordId !== "string") {
    return { ok: false, error: "army_memorial_lookup_invalid" };
  }
  const loaded = readArmyMemorial(world);
  if (!loaded.ok) return loaded;
  const record = loaded.memorial.records.find((entry) => entry.recordId === recordId);
  if (!record || record.ownerId !== ownerId) return { ok: false, error: "army_memorial_record_not_found" };
  return { ok: true, record };
}

export function setArmyResurrectionEntity(world, ownerId, recordId, entityId) {
  if (typeof entityId !== "string" || entityId.length < 1 || entityId.length > 128) {
    return { ok: false, error: "army_memorial_resurrection_id_invalid" };
  }
  const loaded = getArmyMemorialRecord(world, ownerId, recordId);
  if (!loaded.ok) return loaded;
  if (loaded.record.resurrectionEntityId !== null && loaded.record.resurrectionEntityId !== entityId) {
    return { ok: false, error: "army_memorial_resurrection_already_reserved" };
  }
  const current = readArmyMemorial(world);
  if (!current.ok) return current;
  const next = current.memorial.records.map((record) =>
    record.recordId === recordId && record.ownerId === ownerId
      ? { ...record, resurrectionEntityId: entityId }
      : record
  );
  return writeArmyMemorial(world, { schemaVersion: MEMORIAL_SCHEMA_VERSION, records: next });
}

export function clearArmyResurrectionEntity(world, ownerId, recordId, entityId) {
  const loaded = readArmyMemorial(world);
  if (!loaded.ok) return loaded;
  const record = loaded.memorial.records.find((entry) => entry.recordId === recordId && entry.ownerId === ownerId);
  if (!record) return { ok: false, error: "army_memorial_record_not_found" };
  if (record.resurrectionEntityId !== entityId) return { ok: true, cleared: false };
  const next = loaded.memorial.records.map((entry) =>
    entry.recordId === recordId ? { ...entry, resurrectionEntityId: null } : entry
  );
  const saved = writeArmyMemorial(world, { schemaVersion: MEMORIAL_SCHEMA_VERSION, records: next });
  return saved.ok ? { ok: true, cleared: true } : saved;
}

export function removeArmyMemorialRecord(world, ownerId, recordId) {
  const loaded = readArmyMemorial(world);
  if (!loaded.ok) return loaded;
  const existing = loaded.memorial.records.find((record) => record.recordId === recordId);
  if (!existing || existing.ownerId !== ownerId) return { ok: true, removed: false };
  const next = loaded.memorial.records.filter((record) => record.recordId !== recordId);
  const saved = writeArmyMemorial(world, { schemaVersion: MEMORIAL_SCHEMA_VERSION, records: next });
  return saved.ok ? { ok: true, removed: true } : saved;
}
