# Quality gates

Do not treat a successful JSON parse as proof that an add-on is ready. Each change must pass the applicable gates below.

## Every change

1. Parse all changed JSON files.
2. Check identifiers, UUIDs, manifest dependencies, and referenced paths.
3. Check BP/RP pairs together when a feature crosses pack boundaries.
4. Run the structural validator and regression tests.
5. Review multiplayer ownership, persistence, duplicate-event, and invalid-entity cases where relevant.
6. Update feature documentation and the pull request validation notes.

## Models and animation

- Every client entity geometry identifier resolves to an existing geometry definition.
- Every referenced texture exists and uses the exact intended path and case.
- Animation and controller references resolve; animation bone names exist in the matching geometry.
- Attachables and equipment use intentional, verified binding and attachment points.
- Evolution tiers resolve to the correct model/texture/animation set; no silent fallback to an obsolete model.

## Packaging and release

- Both manifests have unique header/module UUIDs and reciprocal pack dependencies.
- Script module dependencies use stable, pinned versions.
- The package contains exactly the intended BP and RP directories, with no duplicate paths.
- The generated archive passes ZIP integrity checks and its file inventory is recorded.
- No Android installation test is requested until static, automated, Creator Tools, and packaging checks are complete.

## Status discipline

Report checks as **passed**, **failed**, or **not run**. Never call a scaffold playable, a validation theoretical, or an in-game feature complete unless the corresponding test has actually been performed.
