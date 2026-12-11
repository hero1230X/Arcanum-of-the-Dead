export function createCooldownGate(cooldownTicks, maximumTrackedPlayers = 2048) {
  if (!Number.isSafeInteger(cooldownTicks) || cooldownTicks < 1 ||
      !Number.isSafeInteger(maximumTrackedPlayers) || maximumTrackedPlayers < 1) {
    throw new TypeError("Cooldown configuration is invalid");
  }
  const lastSuccessfulAction = new Map();

  return Object.freeze({
    isCoolingDown(playerId, currentTick) {
      if (typeof playerId !== "string" || playerId.length < 1 ||
          !Number.isSafeInteger(currentTick) || currentTick < 0) return false;
      for (const [trackedId, lastTick] of lastSuccessfulAction) {
        if (currentTick < lastTick || currentTick - lastTick >= cooldownTicks) {
          lastSuccessfulAction.delete(trackedId);
        }
      }
      const previous = lastSuccessfulAction.get(playerId);
      return previous !== undefined && currentTick - previous < cooldownTicks;
    },
    commit(playerId, currentTick) {
      if (typeof playerId !== "string" || playerId.length < 1 ||
          !Number.isSafeInteger(currentTick) || currentTick < 0) return false;
      if (!lastSuccessfulAction.has(playerId) && lastSuccessfulAction.size >= maximumTrackedPlayers) {
        const oldestId = lastSuccessfulAction.keys().next().value;
        if (oldestId !== undefined) lastSuccessfulAction.delete(oldestId);
      }
      lastSuccessfulAction.set(playerId, currentTick);
      return true;
    },
    get trackedPlayerCount() {
      return lastSuccessfulAction.size;
    },
  });
}
