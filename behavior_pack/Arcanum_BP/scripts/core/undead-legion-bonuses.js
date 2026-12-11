export const LEGION_RESONANCE_RADIUS = 8;
export const UNDEAD_RECOVERY_INTERVAL_TICKS = 200;
export const UNDEAD_COMBAT_RECOVERY_DELAY_TICKS = 100;
export const MAX_LEGION_RESONANCE_ALLIES = 2;

export function calculateLegionResonance(nearbyAlliedUndeadCount) {
  if (!Number.isInteger(nearbyAlliedUndeadCount) || nearbyAlliedUndeadCount < 0) {
    return { ok: false, error: "legion_resonance_count_invalid" };
  }
  const allies = Math.min(nearbyAlliedUndeadCount, MAX_LEGION_RESONANCE_ALLIES);
  return {
    ok: true,
    allies,
    recoveryPerInterval: 1 + allies,
    resistance: allies >= 1,
    strength: allies >= 2,
  };
}
