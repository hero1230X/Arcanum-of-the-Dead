const REGISTRY_PROPERTY = "arcanum:army_registry";
const REGISTRY_SCHEMA_VERSION = 1;
const MAX_REGISTRY_BYTES = 32768;
export const MAX_ARMY_ENTRIES = 128;
export const MAX_UNDEAD_PER_PLAYER = 3;

function hasExactKeys(value, expected) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) return false;
  const keys = Object.keys(value).sort();
  const wanted = [...expected].sort();
  return keys.length === wanted.length && keys.every((key, index) => key === wanted[index]);
}

export function createEmptyArmyRegistry() {
  return { schemaVersion: REGISTRY_SCHEMA_VERSION, units: [] };
}

export function validateArmyRegistry(registry) {
  if (!hasExactKeys(registry, ["schemaVersion", "units"])) {
    return { ok: false, error: "army_registry_shape_invalid" };
  }
  if (registry.schemaVersion !== REGISTRY_SCHEMA_VERSION) {
    return { ok: false, error: "army_registry_version_unsupported" };
  }
  if (!Array.isArray(registry.units) || registry.units.length > MAX_ARMY_ENTRIES) {
    return { ok: false, error: "army_registry_size_invalid" };
  }

  const seenEntityIds = new Set();
  for (const record of registry.units) {
    if (!hasExactKeys(record, ["entityId", "ownerId"]) ||
        typeof record.entityId !== "string" || record.entityId.length < 1 || record.entityId.length > 128 ||
        typeof record.ownerId !== "string" || record.ownerId.length < 1 || record.ownerId.length > 128) {
      return { ok: false, error: "army_registry_record_invalid" };
    }
    if (seenEntityIds.has(record.entityId)) {
      return { ok: false, error: "army_registry_duplicate_entity" };
    }
    seenEntityIds.add(record.entityId);
  }
  return { ok: true };
}

export function readArmyRegistry(world) {
  let stored;
  try {
    stored = world.getDynamicProperty(REGISTRY_PROPERTY);
  } catch {
    return { ok: false, error: "army_registry_read_failed" };
  }

  if (stored === undefined) {
    return { ok: true, registry: createEmptyArmyRegistry(), created: true };
  }
  if (typeof stored !== "string" || stored.length > MAX_REGISTRY_BYTES) {
    return { ok: false, error: "army_registry_storage_invalid" };
  }

  let registry;
  try {
    registry = JSON.parse(stored);
  } catch {
    return { ok: false, error: "army_registry_json_invalid" };
  }
  const validation = validateArmyRegistry(registry);
  return validation.ok ? { ok: true, registry, created: false } : validation;
}

function writeArmyRegistry(world, registry) {
  const validation = validateArmyRegistry(registry);
  if (!validation.ok) return validation;

  let serialized;
  try {
    serialized = JSON.stringify(registry);
    if (serialized.length > MAX_REGISTRY_BYTES) {
      return { ok: false, error: "army_registry_size_limit" };
    }
    world.setDynamicProperty(REGISTRY_PROPERTY, serialized);
  } catch {
    return { ok: false, error: "army_registry_write_failed" };
  }
  return { ok: true };
}

export function countOwnedUndead(world, ownerId) {
  if (typeof ownerId !== "string" || ownerId.length < 1 || ownerId.length > 128) {
    return { ok: false, error: "army_owner_id_invalid" };
  }
  const loaded = readArmyRegistry(world);
  if (!loaded.ok) return loaded;
  return {
    ok: true,
    count: loaded.registry.units.filter((record) => record.ownerId === ownerId).length,
  };
}

export function isRegisteredArmyUnit(world, entityId, ownerId) {
  if (typeof entityId !== "string" || typeof ownerId !== "string") {
    return { ok: false, error: "army_lookup_invalid" };
  }
  const loaded = readArmyRegistry(world);
  if (!loaded.ok) return loaded;
  const record = loaded.registry.units.find((unit) => unit.entityId === entityId);
  return { ok: true, registered: Boolean(record && record.ownerId === ownerId) };
}

export function registerArmyUnit(world, entityId, ownerId) {
  if (typeof entityId !== "string" || entityId.length < 1 || entityId.length > 128 ||
      typeof ownerId !== "string" || ownerId.length < 1 || ownerId.length > 128) {
    return { ok: false, error: "army_registration_input_invalid" };
  }

  const loaded = readArmyRegistry(world);
  if (!loaded.ok) return loaded;
  if (loaded.registry.units.some((record) => record.entityId === entityId)) {
    return { ok: false, error: "army_entity_already_registered" };
  }
  const ownedCount = loaded.registry.units.filter((record) => record.ownerId === ownerId).length;
  if (ownedCount >= MAX_UNDEAD_PER_PLAYER) {
    return { ok: false, error: "army_capacity_reached" };
  }
  if (loaded.registry.units.length >= MAX_ARMY_ENTRIES) {
    return { ok: false, error: "army_world_capacity_reached" };
  }

  const draft = {
    schemaVersion: REGISTRY_SCHEMA_VERSION,
    units: [...loaded.registry.units, { entityId, ownerId }],
  };
  const saved = writeArmyRegistry(world, draft);
  return saved.ok ? { ok: true, count: ownedCount + 1 } : saved;
}

export function unregisterArmyUnit(world, entityId) {
  if (typeof entityId !== "string" || entityId.length < 1 || entityId.length > 128) {
    return { ok: false, error: "army_entity_id_invalid" };
  }
  const loaded = readArmyRegistry(world);
  if (!loaded.ok) return loaded;

  const next = loaded.registry.units.filter((record) => record.entityId !== entityId);
  if (next.length === loaded.registry.units.length) {
    return { ok: true, removed: false };
  }

  const saved = writeArmyRegistry(world, {
    schemaVersion: REGISTRY_SCHEMA_VERSION,
    units: next,
  });
  return saved.ok ? { ok: true, removed: true } : saved;
}
