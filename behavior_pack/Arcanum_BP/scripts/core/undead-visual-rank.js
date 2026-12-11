const RANK_VISUALS = Object.freeze({
  standard: { visualRank: "standard", event: "arcanum:visual_rank_standard" },
  advanced: { visualRank: "advanced", event: "arcanum:visual_rank_advanced" },
  elite: { visualRank: "elite", event: "arcanum:visual_rank_elite" },
});
const CHAMPION_VISUALS = Object.freeze({
  oathbound_bulwark: {
    visualRank: "champion_oathbound_bulwark",
    event: "arcanum:visual_rank_champion_oathbound_bulwark",
    statsEvent: "arcanum:evolution_champion_oathbound_bulwark",
  },
  grave_reaver: {
    visualRank: "champion_grave_reaver",
    event: "arcanum:visual_rank_champion_grave_reaver",
    statsEvent: "arcanum:evolution_champion_grave_reaver",
  },
});
const LEGENDARY_VISUALS = Object.freeze({
  oathbound_bulwark: {
    visualRank: "legendary_sepulchral_warden",
    event: "arcanum:visual_rank_legendary_sepulchral_warden",
    statsEvent: "arcanum:evolution_legendary_sepulchral_warden",
  },
  grave_reaver: {
    visualRank: "legendary_soulrender_knight",
    event: "arcanum:visual_rank_legendary_soulrender_knight",
    statsEvent: "arcanum:evolution_legendary_soulrender_knight",
  },
});

function visualFor(rank, evolutionPath = null) {
  if (rank === "champion") return evolutionPath === null ? RANK_VISUALS.elite : CHAMPION_VISUALS[evolutionPath];
  if (rank === "legendary") return LEGENDARY_VISUALS[evolutionPath];
  return RANK_VISUALS[rank];
}

export function getUndeadVisualRank(rank, evolutionPath = null) {
  return visualFor(rank, evolutionPath)?.visualRank;
}

export function applyUndeadVisualRank(entity, rank, evolutionPath = null) {
  const visual = visualFor(rank, evolutionPath);
  if (!visual) return { ok: false, error: "undead_visual_rank_invalid" };
  if (!entity || entity.isValid === false || typeof entity.triggerEvent !== "function") {
    return { ok: false, error: "undead_visual_entity_invalid" };
  }
  try {
    entity.triggerEvent(visual.event);
    if (visual.statsEvent) entity.triggerEvent(visual.statsEvent);
    const result = { ok: true, event: visual.event, visualRank: visual.visualRank };
    if (visual.statsEvent) result.statsEvent = visual.statsEvent;
    return result;
  } catch {
    return {
      ok: false,
      error: visual.statsEvent ? "undead_rank_state_event_failed" : "undead_visual_event_failed",
      visualRank: visual.visualRank,
      statsEvent: visual.statsEvent,
    };
  }
}
