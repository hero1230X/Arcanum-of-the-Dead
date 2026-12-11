# Arcanum of the Dead — 0.1.12

## Ritual Chamber

- Add an initial Ritual Chamber using a nearby vanilla Enchanting Table as the Ritual Table.
- Add Soul Convergence: consume 1 Ghast Tear, 2 Amethyst Shards, and 4 Bones to restore 30 Necrotic Energy.
- Add Crypt Ward: consume 2 Soul Sand, 1 Glowstone Dust, and 1 Iron Ingot to grant Resistance I for 30 seconds.
- Add Grimoire navigation for ritual readiness and execution.
- Validate station range, exact ingredients, player profile, energy headroom, and cooldown before consumption.
- Add in-session ingredient rollback for inventory write failures, profile-credit failures, and explicit effect rejection.
- Retain ingredients as spent when an effect exception leaves the outcome ambiguous.
- Do not spend or generate Soul Essence.

## Current limitations

- Ritual cooldowns are in-memory and reset on script runtime restart.
- Persistent cooldowns, crash-recovery journals, multi-stage rituals, and interruption/cancellation flows remain future work.
- The Enchanting Table is a temporary station integration. Original Arcanum workstation blocks and dedicated high-fantasy assets remain planned.
- Android/Minecraft runtime acceptance remains outstanding.
