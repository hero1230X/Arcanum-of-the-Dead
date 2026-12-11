# Development roadmap

This roadmap is ordered to prevent gameplay work from being built on an unstable foundation. Detailed feature designs can be revised before their implementation stage.

## Stage 1 — foundation

- [x] Create separate public repository and protect `main` with an active ruleset.
- [x] Establish BP/RP manifests, UUID relationships, stable Script API pin, and project layout.
- [x] Add repeatable structural validation, regression tests, and packaging tooling.
- [x] Merge the initial foundation pull request.

## Stage 2 — design specifications

- [x] Document the v1 player-profile schema, resource identities, persistence policy, and mutation invariants; keep rank ordering provisional until progression design is approved.
- [x] Define provisional playtest values for Necrotic Energy cap, regeneration, and the first spell cost; final balance remains open.
- [ ] Finalize progression unlock costs and death/recovery rules.
- [x] Specify command capacity, ownership verification, and initial multiplayer recovery/cleanup rules.
- [x] Create the Skeleton Warrior entity design sheet before modeling and behavior implementation.

## Stage 3 — player systems

- [x] Implement versioned player profile persistence.
- [x] Implement centralized Soul Essence and Necrotic Energy ledger operations.
- [x] Implement guarded one-rank progression transitions.
- [x] Implement passive Necrotic Energy regeneration and the first castable spell loop (Soul Focus → Soul Drain).
- [ ] Add player-facing status UI after the gameplay loop and API are validated.

## Stage 4 — first undead roster

- [x] Implement the first Skeleton Warrior frontline prototype from behavior through BP/RP assets; in-game AI/animation validation remains open.
- [ ] Implement one ranged unit and one defensive unit using the shared ownership/command services.
- [ ] Add behavior, animation, model, texture, identifier, and reference regression checks for every unit; the current PR adds first-pass coverage for the vanguard.

## Stage 5 — evolution and army management

- [ ] Implement rank evolution with transactional safeguards.
- [x] Implement initial Follow/Guard/Assault orders, a three-unit per-player capacity, owner verification, and death cleanup.\n- [x] Replace craft-item summoning and commands with the non-craftable Grimoire interface and Raise Dead rite.
- [ ] Add recall/despawn, recruit research unlocks, evolution, and richer ownership recovery.
- [ ] Verify persistence and multiplayer edge cases.

## Stage 6 — world content and release

- [ ] Add structures and world encounters after the core loop is stable.
- [ ] Run full static validation, automated tests, Creator Tools checks, and package integrity checks.
- [ ] Perform Android/Minecraft testing only after all theoretical and automated gates pass.
