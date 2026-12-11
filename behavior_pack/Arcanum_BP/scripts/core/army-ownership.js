export const ARMY_OWNER_PROPERTY = "arcanum:owner_id";
export const ARMY_COMMAND_PROPERTY = "arcanum:command_mode";
export const DEFAULT_ARMY_COMMAND = "follow";

function isValidEntity(entity) {
  return Boolean(entity && typeof entity.id === "string" && entity.isValid !== false);
}

export function bindUndeadOwner(unit, player) {
  if (!isValidEntity(unit) || !isValidEntity(player)) {
    return { ok: false, error: "ownership_entity_invalid" };
  }

  let tameable;
  try {
    tameable = unit.getComponent("minecraft:tameable");
    if (!tameable || tameable.isTamed) {
      return { ok: false, error: "ownership_component_unavailable" };
    }
    if (!tameable.tame(player)) {
      return { ok: false, error: "ownership_tame_rejected" };
    }
    if (!tameable.isTamed || tameable.tamedToPlayerId !== player.id) {
      return { ok: false, error: "ownership_verification_failed" };
    }

    unit.setDynamicProperty(ARMY_OWNER_PROPERTY, player.id);
    unit.setDynamicProperty(ARMY_COMMAND_PROPERTY, DEFAULT_ARMY_COMMAND);
    unit.addTag("arcanum:summoned_undead");
    unit.triggerEvent("arcanum:command_follow");
  } catch {
    return { ok: false, error: "ownership_binding_failed" };
  }
  return { ok: true, ownerId: player.id };
}

export function isUndeadOwnedBy(unit, player) {
  if (!isValidEntity(unit) || !isValidEntity(player)) return false;

  try {
    const ownerId = unit.getDynamicProperty(ARMY_OWNER_PROPERTY);
    const tameable = unit.getComponent("minecraft:tameable");
    return typeof ownerId === "string" &&
      ownerId === player.id &&
      Boolean(tameable && tameable.isTamed && tameable.tamedToPlayerId === player.id) &&
      unit.hasTag("arcanum:summoned_undead");
  } catch {
    return false;
  }
}
