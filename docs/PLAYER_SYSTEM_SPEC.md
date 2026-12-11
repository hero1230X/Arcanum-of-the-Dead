# Player profile and resource system — v1

## Scope

This first gameplay foundation establishes one server-authoritative player profile and the only supported resource mutation path. It does not yet add spell casting, resource regeneration, a HUD, custom items, minions, or balance tuning.

## Persistent profile

- Storage: one namespaced dynamic property on the player entity, `arcanum:player_profile`.
- Schema version: `1`.
- Fields: `schemaVersion`, `soulEssence`, `necroticEnergy`, and `rank`.
- Initial values: Soul Essence is `0`, Necrotic Energy is `50`, and rank is `initiate`. The starting energy is a provisional playtest reserve.
- Values are non-negative safe integers. The serialized record is limited to 2 KiB.
- The profile belongs to the player entity, not a display name, so two players cannot overwrite one another by choosing the same name.
- Death/respawn does not intentionally reset the profile. No death penalty or recovery mechanic is introduced in this foundation.

## Failure and migration policy

- Missing data creates the v1 default once.
- Malformed JSON, wrong field types, extra fields, invalid values, oversized data, and unknown schema versions fail closed.
- Invalid stored data is never silently replaced with a fresh profile.
- Schema changes require an explicit migration with tests for valid, partial, corrupt, and unknown-version inputs.
- Mutations use a validated draft and write one serialized property only after all preconditions pass.

## Resource ledger

- Canonical resources: Soul Essence (`soulEssence`) and Necrotic Energy (`necroticEnergy`).
- All credits and spends go through `adjustResource`; feature code must not edit balances directly.
- Amounts must be positive safe integers. Spending cannot produce a negative balance; Soul Essence credits cannot overflow JavaScript's safe-integer range.
- Necrotic Energy has a provisional cap of `100`; all credits and refunds clamp to that cap.
- Necrotic Energy regenerates by `2` every `40` game ticks for active players. Offline regeneration is not implemented.
- Soul Drain currently costs `15` Necrotic Energy. These values are playtest tuning, not final balance commitments.

## Progression

The provisional rank order is Initiate → Gravecaller → Necromancer → Deathweaver → Lich Lord → Death Sovereign. The v1 promotion API permits only a one-rank forward transition. The names/order can be revised before progression is exposed to players. Unlock requirements, Soul Essence costs, and reset/respec rules remain to be designed.

## Multiplayer and authority

- The server script creates/loads the profile on the player-spawn event.
- Each player's record is attached to that player; no shared name-keyed map or client-supplied owner key is used.
- Resource mutation and rank transition APIs execute in server-side script code only.
- Corrupt data is preserved for diagnosis rather than overwritten. A player is notified that their profile could not be loaded.

## Not yet implemented

No HUD, spell selection wheel, additional spells, army capacity, ownership registry, undead entity, Soul Essence earning source, or death/recovery gameplay is part of this system yet. New features must consume this profile and ledger rather than create parallel storage.
