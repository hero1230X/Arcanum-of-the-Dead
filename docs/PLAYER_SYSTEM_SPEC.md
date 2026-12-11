# Player profile and resource system — v1

## Scope and implementation status

This document describes the current player profile, resource ledger, and first playable magic loop. It is not a final progression-balance specification.

Implemented: versioned player persistence, centralized resource mutations, guarded one-rank promotion, active-player Necrotic Energy regeneration, Soul Focus, and Soul Drain.

Not implemented: a player HUD/Dossier, an in-world Soul Essence earning loop, rank unlock requirements or costs, school mastery, a spell-selection interface, and death/recovery gameplay.

## Persistent profile

- Storage: one namespaced dynamic property on the player entity, `arcanum:player_profile`.
- Schema version: `1`.
- Fields: `schemaVersion`, `soulEssence`, `necroticEnergy`, and `rank`.
- Initial values: Soul Essence `0`, Necrotic Energy `50`, and rank `initiate`. Starting energy is a provisional playtest reserve.
- Resource values are non-negative safe integers. The serialized record is limited to 2 KiB.
- The profile belongs to the player entity, not a display name.
- Ordinary death/respawn does not intentionally reset the profile. No death penalty or recovery mechanic is implemented.

## Failure and migration policy

- Missing data creates the v1 default once.
- Malformed JSON, wrong field types, extra fields, invalid values, oversized data, and unknown schema versions fail closed.
- Invalid stored data is never silently replaced with a fresh profile.
- Schema changes require an explicit migration and tests for valid, partial, corrupt, and unknown-version inputs.
- Mutations use a validated draft and write one serialized property only after preconditions pass.

## Resource ledger

- Canonical player-profile resources: Soul Essence (`soulEssence`) and Necrotic Energy (`necroticEnergy`).
- Credits and spends go through the shared `adjustResource` operation. Feature code must not edit balances directly.
- Amounts must be positive safe integers. Spending cannot produce a negative balance.
- Soul Essence has no configured cap, but credits cannot overflow JavaScript's safe-integer range.
- Necrotic Energy has a provisional cap of `100`; credits and refunds clamp to that cap.
- Active players regenerate `2` Necrotic Energy every `40` game ticks. Offline regeneration is not implemented.
- Soul Drain costs `15` Necrotic Energy. These values are playtest tuning, not final balance commitments.

**Soul Essence is not yet a usable progression economy.** The profile and ledger can store and mutate it, but Arcanum does not yet have a validated in-world earning source or designed progression sinks. Do not add Soul Essence costs to summons, rituals, stations, or unlocks until a real source, reward deduplication, and transaction tests exist.

**Command Capacity is not a player-profile currency.** The current army limit is enforced by the army registry (3 owned units per player and 128 registered units per world). Do not add a spendable Command Capacity balance or a second capacity store without a separate approved design.

## Player rank

The current profile rank values are Initiate → Gravecaller → Necromancer → Deathweaver → Lich Lord → Death Sovereign. The promotion API accepts only a one-rank forward transition.

The names and order remain provisional. The code does not yet define experience thresholds, Soul Essence costs, unlock prerequisites, respec rules, or a player-facing promotion flow. A valid API transition is not proof that the player has earned an in-game promotion; callers must enforce approved progression conditions before invoking it.

## Implemented magic loop

Soul Focus (`arcanum:soul_focus`) is a non-consumed cast item. Its current recipe uses one amethyst shard, one bone, and one stick in a vertical column. The initial item icon still uses a temporary vanilla texture.

Soul Drain is the first castable spell. It costs 15 Necrotic Energy, targets the nearest valid living non-player entity in line of sight up to 12 blocks, deals 6 damage, restores up to 3 health, and has a 120-tick successful-cast cooldown. The shared ledger is charged only after the cast preconditions pass; rejected damage is refunded, while an ambiguous engine exception is not automatically refunded to avoid duplicating value.

See `MAGIC_SYSTEM_SPEC.md` for its full targeting, cooldown, and failure behavior.

## Multiplayer and authority

- The server creates or loads the profile on player spawn.
- Each player's record is attached to that player; no display-name-keyed shared map or client-supplied owner key is used.
- Resource mutation and rank transition APIs execute in server-side script code only.
- Corrupt data is preserved for diagnosis rather than overwritten. A player is notified that their profile could not be loaded.

## Remaining work

- Player status UI/Dossier with rank, Soul Essence, Necrotic Energy, progression state, and milestone history.
- Approved player-rank requirements and promotion feedback.
- A tested Soul Essence reward source and balanced sinks.
- School mastery and spell unlock progression.
- Explicit death/recovery design, if introduced.

New features must use this profile and shared ledger rather than create parallel player-resource storage.