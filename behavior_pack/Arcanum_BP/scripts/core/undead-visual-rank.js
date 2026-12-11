const RANK_VISUALS = Object.freeze({
  standard: { visualRank: "standard", event: "arcanum:visual_rank_standard" },
  advanced: { visualRank: "advanced", event: "arcanum:visual_rank_advanced" },
  elite: { visualRank: "elite", event: "arcanum:visual_rank_elite" },
  champion: { visualRank: "champion", event: "arcanum:visual_rank_champion" },
});
const LEGENDARY_VISUALS = Object.freeze({
  oathbound_bulwark: { visualRank: "oathbound_bulwark", event: "arcanum:visual_rank_oathbound_bulwark" },
  grave_reaver: { visualRank: "grave_reaver", event: "arcanum:visual_rank_grave_reaver" },
});
export function getUndeadVisualRank(rank, evolutionPath = null) {
  if (rank === "legendary") return LEGENDARY_VISUALS[evolutionPath]?.visualRank;
  return RANK_VISUALS[rank]?.visualRank;
}
export function applyUndeadVisualRank(entity, rank, evolutionPath = null) {
  const visual = rank === "legendary" ? LEGENDARY_VISUALS[evolutionPath] : RANK_VISUALS[rank];
  if (!visual) return { ok: false, error: "undead_visual_rank_invalid" };
  if (!entity || entity.isValid === false || typeof entity.triggerEvent !== "function") return { ok: false, error: "undead_visual_entity_invalid" };
  try {
    entity.triggerEvent(visual.event);
    return { ok: true, event: visual.event, visualRank: visual.visualRank };
  } catch {
    return { ok: false, error: "undead_visual_event_failed", visualRank: visual.visualRank };
  }
}
