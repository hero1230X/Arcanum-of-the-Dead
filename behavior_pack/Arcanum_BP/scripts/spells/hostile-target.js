export function isEligibleHostileMonster(target) {
  if (!target || target.isValid === false || typeof target.matches !== "function") return false;
  try {
    return target.matches({
      families: ["monster"],
      excludeFamilies: ["arcanum_undead"],
    });
  } catch {
    return false;
  }
}

export function selectHostileTarget(player, range) {
  if (!player || typeof player.getEntitiesFromViewDirection !== "function" ||
      !Number.isFinite(range) || range <= 0) {
    return { ok: false, error: "caster_invalid" };
  }

  let hits;
  try {
    hits = player.getEntitiesFromViewDirection({ maxDistance: range });
  } catch {
    return { ok: false, error: "target_query_failed" };
  }
  if (!Array.isArray(hits)) return { ok: false, error: "target_query_failed" };

  const ordered = hits
    .filter((hit) => hit && hit.entity && Number.isFinite(hit.distance) &&
      hit.distance >= 0 && hit.distance <= range)
    .sort((left, right) => left.distance - right.distance);

  for (const hit of ordered) {
    const target = hit.entity;
    if (!target || target.typeId === "minecraft:player" || !isEligibleHostileMonster(target)) continue;
    try {
      const health = target.getComponent("minecraft:health");
      if (health && Number.isFinite(health.currentValue) && health.currentValue > 0) {
        return { ok: true, target };
      }
    } catch {
      // Ignore targets that become invalid while the raycast result is inspected.
    }
  }
  return { ok: false, error: "no_valid_hostile_target" };
}
