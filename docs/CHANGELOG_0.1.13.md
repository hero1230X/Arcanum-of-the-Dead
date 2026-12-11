# Arcanum of the Dead — 0.1.13

## Persistent ritual cooldowns

- Replace in-memory ritual cooldown gates with a separate, versioned per-player dynamic-property state.
- Persist absolute world-tick expiry for Soul Convergence and Crypt Ward.
- Validate exact schema, allow-listed ritual IDs, and safe integer expiry values.
- Reserve a ritual cooldown before consuming ingredients.
- Restore the previous cooldown state when an in-session ingredient commit, resource credit, or explicit effect rejection is safely rolled back.
- Keep the cooldown reservation when effect application is ambiguous or inventory recovery is incomplete, preventing free duplicate execution.
- Fail closed on malformed or unreadable ritual state without overwriting it.
- Keep ritual cooldown state separate from player profile schema v4.

## Validation and limitations

- Add tests for persistence across player reload, per-ritual independence, malformed state, failed writes, and cooldown rollback.
- Crash-recovery journals for interruptions between inventory and effect/resource commits remain outstanding.
- Custom Arcanum workstation blocks and assets remain planned.
- Android/Minecraft runtime acceptance remains outstanding.
