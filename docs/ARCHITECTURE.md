# Technical architecture

## Pack boundaries

The Behavior Pack (\`behavior_pack/Arcanum_BP\`) owns server-authoritative gameplay: entity behavior, items, blocks, loot, recipes, functions, and Script API code.

The Resource Pack (\`resource_pack/Arcanum_RP\`) owns client presentation: client entity definitions, geometry, animations, animation controllers, render controllers, textures, particles, sounds, and localization.

Every custom entity or item must be traced across both packs wherever the format requires a server definition and a client presentation definition. Identifiers and file paths are canonical data, not informal naming suggestions.

## Shared script architecture

Feature systems should depend on shared services rather than each creating their own rules. Planned shared boundaries include:

- **Identity/registry:** canonical identifiers and controlled registration of feature systems.
- **Persistence:** versioned, validated save data with safe defaults and migration paths.
- **Soul/progression:** one authoritative account of soul resources and player progression.
- **Command/ownership:** one authoritative owner model, command-capacity calculation, and minion registration path.
- **Events/runtime:** centralized initialization and guarded event subscriptions.

The initial entry point is deliberately small. It proves that the script module is wired into the manifest but does not yet register gameplay systems.

## Reliability requirements

- Keep server-authoritative state on the server; do not trust client presentation for ownership or progression decisions.
- Make event handlers idempotent so duplicate event delivery cannot duplicate rewards, minions, or evolution actions.
- Validate entity validity and component availability before use; handle expected API exceptions at system boundaries.
- Version persistent data and validate it before reading or migrating it.
- Avoid synchronous command execution when a typed Script API exists.
- Keep per-tick work bounded; use event-driven work where possible.
- Register each logical service once. Creatures should consume shared services, not implement competing versions of them.

## Dependencies

The Behavior Pack pins stable \`@minecraft/server\` 2.12.0. Preview/beta API dependencies are excluded from the foundation. Any future API upgrade must be checked against the target Bedrock release, manifest, typings, and validation suite before changing the pin.
