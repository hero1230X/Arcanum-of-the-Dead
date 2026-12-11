import { ARMY_COMMAND_PROPERTY, DEFAULT_ARMY_COMMAND, isUndeadOwnedBy } from "./army-ownership.js";
import { isRegisteredArmyUnit } from "./army-registry.js";

export const ARMY_COMMANDS = Object.freeze(["follow", "guard", "assault"]);

export function readArmyCommand(unit) {
  let value;
  try {
    value = unit.getDynamicProperty(ARMY_COMMAND_PROPERTY);
  } catch {
    return { ok: false, error: "army_command_read_failed" };
  }
  if (value === undefined) return { ok: true, command: DEFAULT_ARMY_COMMAND };
  return ARMY_COMMANDS.includes(value)
    ? { ok: true, command: value }
    : { ok: false, error: "army_command_value_invalid" };
}

export function setArmyCommand(world, unit, player, nextCommand) {
  if (!ARMY_COMMANDS.includes(nextCommand)) {
    return { ok: false, error: "army_command_unknown" };
  }
  if (!isUndeadOwnedBy(unit, player)) {
    return { ok: false, error: "army_owner_mismatch" };
  }
  const registered = isRegisteredArmyUnit(world, unit.id, player.id);
  if (!registered.ok) return registered;
  if (!registered.registered) return { ok: false, error: "army_unit_not_registered" };

  const previous = readArmyCommand(unit);
  if (!previous.ok) return previous;
  if (previous.command === nextCommand) {
    return { ok: true, command: nextCommand, changed: false };
  }

  try {
    unit.triggerEvent("arcanum:command_" + nextCommand);
  } catch {
    return { ok: false, error: "army_command_event_failed" };
  }

  try {
    unit.setDynamicProperty(ARMY_COMMAND_PROPERTY, nextCommand);
  } catch {
    try {
      unit.triggerEvent("arcanum:command_" + previous.command);
    } catch {
      return { ok: false, error: "army_command_rollback_failed" };
    }
    return { ok: false, error: "army_command_persist_failed" };
  }
  return { ok: true, command: nextCommand, changed: true };
}

export function cycleArmyCommand(world, unit, player) {
  const current = readArmyCommand(unit);
  if (!current.ok) return current;
  const index = ARMY_COMMANDS.indexOf(current.command);
  const next = ARMY_COMMANDS[(index + 1) % ARMY_COMMANDS.length];
  return setArmyCommand(world, unit, player, next);
}
