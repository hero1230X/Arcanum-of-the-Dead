# Technical architecture

## Pack boundaries

The Behavior Pack (`behavior_pack/Arcanum_BP`) owns server-authoritative gameplay: entity behavior, items, blocks, loot, recipes, functions, and Script API code.

The Resource Pack (`resource_pack/Arcanum_RP`) owns client presentation: client entity definitions, geometry, animations, animation controllers, render controllers, textures, particles, sounds, and localization.

Every custom entity or item must be traced across both packs wherever the format requires a server definition and a client presentation definition. Identifiers and file paths are canonical data, not informal naming suggestions.

## Current runtime composition

The script entry point registers the player, magic, army, Grimoire, undead Battle Merit progression, and undead Legion bonus systems. Shared registration and logging are centralized through the core registry and logger.

Current system modules:
- Player profile and resource ledger.
- Soul Focus / Soul Drain magic loop.
- Army summoning, ownership, registry, and command services.
- Grimoire user interface.
- Skeleton Warrior Battle Merit, persistent progression, visual rank restoration, and notifications.
- Skeleton Warrior Legion Resonance, recovery, branch abilities, and Soulrender sweep.

The repository tree and registration points are the source of truth for the current runtime composition. Do not describe the script entry point as a placeholder that only proves module wiring.

## Shared service boundaries

- **Identity and registry:** canonical identifiers, verified owner identity, and controlled registration.
- **Persistence:** versioned, validated player profiles, army registry records, and per-undead progression records.
- **Soul and player progression:** one player profile and one shared resource ledger; feature code must not create parallel player balances or rank stores.
- **Army ownership and commands:** one authoritative owner model, registry-backed capacity checks, and shared summon/order services.
- **Undead advancement:** individual Battle Merit, permanent evolution path selection, and visual/stat synchronization for supported units.
- **Events and runtime:** centralized system registration with guarded event subscriptions and bounded recurring work.

The current hard army limits are 3 registered units per player and 128 per world. These are registry capacity rules, not a spendable player-profile Command Capacity balance.

## Persistence and authority

- Keep server-authoritative state on the server; do not trust client presentation for ownership, costs, unlocks, or progression decisions.
- Attach player profiles to player entities, and use stable engine identity rather than display names.
- Verify ownership using Arcanum's owner property, engine tame-owner association, and registry membership where required.
- Version persistent data and validate it before reading or migrating it.
- Preserve malformed or unsupported data for diagnosis; never silently replace it with fresh defaults.
- Make event handlers and reward operations idempotent where possible so duplicate delivery cannot duplicate rewards, minions, or evolution actions.
- Bound registries, transient combat contribution maps, notification queues, and recurring work.
- Handle expected API exceptions at system boundaries and preserve safe failure behavior.
- Avoid synchronous command execution when a typed stable Script API exists.
- Register each logical service once. Units consume shared services rather than implementing competing versions.

## Dependencies

The Behavior Pack pins stable `@minecraft/server` 2.12.0 and the stable UI dependency. Preview/beta API dependencies are excluded. Any future API upgrade must be checked against the target Bedrock release, manifest, typings, and validation suite before changing the pin.

## Validation boundary

Automated unit tests, static security checks, manifest/JSON validation, deterministic packaging, and Mojang Creator Tools validation can verify repository-level invariants. They cannot prove live Bedrock event ordering, pathfinding, animation playback, visual quality, combat feel, or mobile UI behavior.

The exact built `.mcaddon` artifact must be imported into the target retail Bedrock version and tested in a copied world. Record the game version, artifact SHA-256, pack activation, startup and Content Log output, UI flow, spell behavior, summoning, orders, evolution, persistence across relog, and multiplayer observations. Never label a feature Android/Minecraft-tested without that test.