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
- [ ] Specify command capacity, ownership, and multiplayer recovery rules.
- [ ] Create complete entity design sheets before modeling or behavior implementation.

## Stage 3 — player systems

- [x] Implement versioned player profile persistence.
- [x] Implement centralized Soul Essence and Necrotic Energy ledger operations.
- [x] Implement guarded one-rank progression transitions.
- [x] Implement passive Necrotic Energy regeneration and the first castable spell loop (Soul Focus → Soul Drain).
- [ ] Add player-facing status UI after the gameplay loop and API are validated.

## Stage 4 — first undead roster

- [ ] Implement one complete frontline unit from behavior through final visual assets.
- [ ] Implement one ranged unit and one defensive unit using the shared ownership/command services.
- [ ] Add behavior, animation, model, texture, identifier, and reference regression checks for every unit.

## Stage 5 — evolution and army management

- [ ] Implement rank evolution with transactional safeguards.
- [ ] Implement command orders, capacity, recall, and ownership recovery.
- [ ] Verify persistence and multiplayer edge cases.

## Stage 6 — world content and release

- [ ] Add structures and world encounters after the core loop is stable.
- [ ] Run full static validation, automated tests, Creator Tools checks, and package integrity checks.
- [ ] Perform Android/Minecraft testing only after all theoretical and automated gates pass.
