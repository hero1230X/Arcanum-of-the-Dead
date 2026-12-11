# Development roadmap

This roadmap is ordered to prevent gameplay work from being built on an unstable foundation. Detailed feature designs can be revised before their implementation stage.

## Stage 1 — foundation

- [x] Create separate public repository and protect \`main\` with an active ruleset.
- [x] Establish BP/RP manifests, UUID relationships, stable Script API pin, and project layout.
- [x] Add repeatable structural validation, regression tests, and packaging tooling.
- [ ] Confirm the initial foundation pull request is merged.

## Stage 2 — design specifications

- [ ] Lock the resource economy, progression ranks, spell list, and command-capacity rules.
- [ ] Specify ownership, persistence, multiplayer behavior, and death/recovery rules.
- [ ] Create complete entity design sheets before modeling or behavior implementation.

## Stage 3 — player systems

- [ ] Implement shared persistence and player state.
- [ ] Implement soul/resource and progression services.
- [ ] Implement the first complete spell loop and UI only after API validation.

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
