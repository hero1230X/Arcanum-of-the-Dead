const LOADOUT_PROPERTY = "arcanum:spell_loadout";
const LOADOUT_SCHEMA_VERSION = 1;
export const SPELL_SLOT_COUNT = 3;

export const EQUIPPABLE_SPELLS = Object.freeze({
  soul_drain: Object.freeze({ id: "soul_drain", name: "Soul Drain", school: "Death Magic", itemId: "arcanum:soul_focus" }),
  soul_mend: Object.freeze({ id: "soul_mend", name: "Soul Mend", school: "Soulcraft", itemId: "arcanum:soul_mend_focus" }),
  sanguine_bolt: Object.freeze({ id: "sanguine_bolt", name: "Sanguine Bolt", school: "Blood Magic", itemId: "arcanum:sanguine_bolt_focus" }),
  withering_hex: Object.freeze({ id: "withering_hex", name: "Withering Hex", school: "Curses", itemId: "arcanum:withering_hex_focus" }),
  legion_rally: Object.freeze({ id: "legion_rally", name: "Legion Rally", school: "Dominion", itemId: "arcanum:legion_rally_focus" }),
});

const SPELL_IDS = new Set(Object.keys(EQUIPPABLE_SPELLS));

export function createDefaultSpellLoadout() {
  return { schemaVersion: LOADOUT_SCHEMA_VERSION, slots: ["soul_drain", null, null] };
}

export function validateSpellLoadout(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      Object.keys(value).sort().join(",") !== "schemaVersion,slots" ||
      value.schemaVersion !== LOADOUT_SCHEMA_VERSION ||
      !Array.isArray(value.slots) || value.slots.length !== SPELL_SLOT_COUNT) {
    return { ok: false, error: "spell_loadout_invalid" };
  }
  const seen = new Set();
  for (const id of value.slots) {
    if (id !== null && (typeof id !== "string" || !SPELL_IDS.has(id) || seen.has(id))) {
      return { ok: false, error: "spell_loadout_invalid" };
    }
    if (id !== null) seen.add(id);
  }
  return { ok: true };
}

export function readSpellLoadout(player) {
  if (!player || typeof player.getDynamicProperty !== "function") {
    return { ok: false, error: "spell_loadout_player_invalid" };
  }
  let stored;
  try { stored = player.getDynamicProperty(LOADOUT_PROPERTY); }
  catch { return { ok: false, error: "spell_loadout_read_failed" }; }
  if (stored === undefined) return { ok: true, loadout: createDefaultSpellLoadout(), created: true };
  if (typeof stored !== "string" || stored.length > 256) return { ok: false, error: "spell_loadout_storage_invalid" };
  let parsed;
  try { parsed = JSON.parse(stored); }
  catch { return { ok: false, error: "spell_loadout_json_invalid" }; }
  const valid = validateSpellLoadout(parsed);
  return valid.ok ? { ok: true, loadout: parsed, created: false } : valid;
}

export function writeSpellLoadout(player, loadout) {
  const valid = validateSpellLoadout(loadout);
  if (!valid.ok) return valid;
  try {
    const serialized = JSON.stringify(loadout);
    if (serialized.length > 256) return { ok: false, error: "spell_loadout_size_invalid" };
    player.setDynamicProperty(LOADOUT_PROPERTY, serialized);
  } catch {
    return { ok: false, error: "spell_loadout_write_failed" };
  }
  return { ok: true };
}

export function setSpellLoadoutSlot(player, slotIndex, spellId) {
  if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= SPELL_SLOT_COUNT) {
    return { ok: false, error: "spell_slot_invalid" };
  }
  if (spellId !== null && (typeof spellId !== "string" || !SPELL_IDS.has(spellId))) {
    return { ok: false, error: "spell_unknown" };
  }
  const loaded = readSpellLoadout(player);
  if (!loaded.ok) return loaded;
  if (spellId !== null && loaded.loadout.slots.some((id, index) => index !== slotIndex && id === spellId)) {
    return { ok: false, error: "spell_already_equipped" };
  }
  const next = { schemaVersion: LOADOUT_SCHEMA_VERSION, slots: [...loaded.loadout.slots] };
  next.slots[slotIndex] = spellId;
  const saved = writeSpellLoadout(player, next);
  return saved.ok ? { ok: true, loadout: next } : saved;
}

export function isSpellEquipped(player, spellId) {
  if (!SPELL_IDS.has(spellId)) return { ok: false, error: "spell_unknown" };
  const loaded = readSpellLoadout(player);
  if (!loaded.ok) return loaded;
  return { ok: true, equipped: loaded.loadout.slots.includes(spellId), loadout: loaded.loadout };
}
