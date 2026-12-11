# Development roadmap

This roadmap distinguishes implemented code from design-only features and live-game acceptance. A checked item means the repository contains the stated implementation or validation gate; it does not imply Android/Minecraft runtime acceptance.

## Stage 1 — foundation

- [x] Create separate public repository and protect `main` with an active ruleset.
- [x] Establish BP/RP manifests, UUID relationships, stable Script API pin, and project layout.
- [x] Add repeatable structural validation, regression tests, security assurance, and deterministic packaging.
- [x] Publish the versioned addon artifact through GitHub Actions.
- [x] Merge the initial foundation and security-assurance work.

## Stage 2 — design specifications and first systems

- [x] Document the v1/v2/v3/v4 player-profile schemas, explicit migrations, resource identities, persistence policy, and mutation invariants.
- [x] Define provisional Necrotic Energy cap, regeneration, and first-spell playtest values.
- [x] Specify army ownership, registry limits, command authority, and initial cleanup behavior.
- [x] Create the Skeleton Warrior design sheet before modeling and behavior implementation.
- [x] Specify Skeleton Warrior Battle Merit thresholds, award caps, permanent Champion paths, branch abilities, and recovery bonuses.
- [x] Define a provisional merit-based player-rank ladder with six ranks, mastery/lifetime milestones, and explicit one-rank promotions; retail balance remains pending.
- [ ] Finalize player-rank costs/rewards, death/recovery rules, and the long-term Soul Essence economy.

## Stage 3 — player systems

- [x] Implement versioned player profile persistence through schema v4 with explicit v1/v2/v3 migrations.
- [x] Implement centralized Soul Essence and Necrotic Energy ledger operations.
- [x] Add idempotent Soul Essence reward receipts, bounded pending-credit recovery, and login recovery after failed profile writes.
- [x] Implement guarded one-rank player-rank transitions with explicit eligibility checks and a confirmed Grimoire promotion flow.
- [x] Implement passive Necrotic Energy regeneration and the first castable spell loop (Soul Focus → Soul Drain).
- [x] Add the initial read-only Grimoire Dossier backed by the shared player profile and army registry.
- [x] Extend the Dossier with lifetime statistics, eight persistent achievements, a bounded Chronicle, and Grimoire navigation.
- [x] Add provisional rank requirements, Dossier progress display, missing-milestone feedback, and explicit promotion confirmation.
- [ ] Balance rank thresholds and design future rank rewards/costs after retail playtesting.

## Stage 4 — first undead and shared army services

- [x] Implement the original Skeleton Warrior frontline entity and its BP/RP assets.
- [x] Implement Grimoire Raise Dead, targeted Follow/Guard/Assault orders, owner verification, a three-unit per-player limit, a 128-unit world registry limit, and death cleanup.
- [x] Implement multi-unit Follow/Guard/Assault orders, Recall All (Follow), and confirmed individual Warrior dismissal with registry rollback on removal failure.
- [ ] Implement additional Arcanum-native unit roles using the shared ownership/command services.
- [ ] Expand regression coverage for each later unit's behavior, animation, geometry, texture, identifiers, and references.
- [ ] Complete in-game validation of Skeleton Warrior AI, pathing, animation playback, and combat behavior.

## Stage 5 — Skeleton Warrior advancement and richer army management

- [x] Implement individual versioned Battle Merit records and thresholds: Standard, Advanced, Elite, Champion, Legendary.
- [x] Implement exactly two permanent Champion branches: Oathbound Bulwark → Sepulchral Warden and Grave Reaver → Soulrender Knight.
- [x] Implement four branch-specific evolved forms, dedicated render states, stats, abilities, and Grimoire choice/confirmation.
- [x] Implement persistent rank notifications and same-owner Legion Resonance/recovery.
- [x] Implement Soulrender's bounded secondary-target sweep with target exclusions and recursion guard.
- [x] Implement Recall All as a server-validated group Follow order and confirmed individual dismissal.
- [x] Implement bounded Legion Memorial records and Grimoire resurrection with progression restoration, owner/capacity checks, Necrotic Energy cost, and duplicate-recovery protection.
- [ ] Implement formations, equipment upgrades, and additional recruit unlocks.
- [ ] Verify long-session persistence, offline owner behavior, multiplayer edge cases, and live combat progression.

## Stage 6 — player-facing magic, rituals, economy, and stations

- [x] Implement the initial Soul Drain spell and Soul Focus casting item.
- [x] Add a Grimoire spellbook index with the six school actions, costs, effects, and a separate school-mastery page.
- [x] Implement six independent school-mastery tracks, five tiers, and successful-action integration across the six school actions.
- [x] Add Soul Mend, Sanguine Bolt, Withering Hex, and Legion Rally as castable focus-item services alongside Soul Drain.
- [x] Implement three persistent Grimoire spell slots, unique spell assignment, and server-side cast eligibility.
- [ ] Design mastery-gated spell unlocks after playtesting the current spell roster.
- [x] Implement the first bounded Soul Essence source: natural hostile kills, top direct player contributor, one reward per target, and a 10-per-player-per-world-day cap.
- [ ] Playtest and balance Soul Essence acquisition before introducing costs or sinks.
- [x] Implement the first Ritual Chamber at an Enchanting Table with Soul Convergence and Crypt Ward, ingredient validation, cooldowns, and in-session rollback.\n- [x] Persist per-player ritual cooldowns and reserve them before ingredient consumption.\n- [ ] Add crash-recovery journals, ritual tiers, interruption/cancellation behavior, and durable transaction guarantees.
- [ ] Design original Arcanum workstation blocks with dedicated high-fantasy assets, distinct functions, recipes, progression gates, and mobile-safe UI.
- [x] Implement player-facing resource status, lifetime statistics, achievements, and Chronicle navigation.
- [x] Implement the first player-rank progress and promotion prototype; threshold balance remains open.

## Stage 7 — exploration, structures, collection, and release acceptance

- [ ] Specify and implement Ancient Crypts, Ritual Chambers, Necromancer Fortresses, and Haunted Graveyards one family at a time.
- [ ] Add exploration discovery/completion records, loot, lore, recipes, and structure performance limits.
- [x] Add eight achievement/rank-earned player titles with persistent active-title selection in the Grimoire.\n- [ ] Design relics and collection records as extensions of the shared profile/ledger.
- [x] Maintain automated validation, security audit, CodeQL, Creator Tools validation, package integrity checks, and release artifact generation in CI.
- [ ] Perform Android/Minecraft testing of the exact packaged artifact only after automated gates pass; record client version, artifact hash, test world, and Content Log results.

## Implementation order

The next work must first reconcile documentation and close the design gaps. Then proceed in this order:

1. Playtest the current rank and title progression, then implement original ritual/workstation services and army equipment/formations.
2. Playtest the provisional rank ladder, spell loadout usability, and bounded Soul Essence source; only then design any resource sinks.
3. Expand and balance the six-school spell roster and mastery rewards using the existing server-authoritative ledger.
4. Expand the ritual framework with persistent recovery, then replace the temporary vanilla station integration with original Arcanum workstation blocks.
5. One structure family at a time, with bounded generation and discovery tracking.
6. Relics, broader collection, balancing, and exact-artifact Android acceptance.

No Gravebound creature roster, creature concept, code, identifier, model, texture, geometry, or animation is in scope.