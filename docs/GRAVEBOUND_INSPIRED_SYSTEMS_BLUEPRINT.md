# Arcanum of the Dead — Gravebound-Inspired Systems Blueprint

**Status:** Design baseline; not an implementation claim  
**Target:** Minecraft Bedrock 1.26.70+  
**Visual identity:** High fantasy  
**Reference material:** Gravebound v2.42.31 playable build and the v2.42.14 source archive  
**Scope boundary:** Systems, interface philosophy, progression, world content, crafting, presentation and engineering lessons only.

## 1. Non-negotiable separation from Gravebound

This document deliberately excludes Gravebound's undead roster. Do not import, copy, port, recreate, adapt or reference its creature roster, creature-specific concepts, entity definitions, behavior, identifiers, geometry, models, textures, animations, render controllers, spawn rules or creature-specific visual designs. Do not inspect roster assets as implementation templates. Arcanum's existing Skeleton Warrior and its separately designed progression remain Arcanum-native.

The source archive is a design and engineering reference, not a source-code donor. Reimplement approved general systems in Arcanum's architecture, APIs, identifiers and visual language. No Gravebound source code or assets are to be copied.

## 2. Design objective

Arcanum should feel like a complete high-fantasy necromancy RPG expansion, not merely an undead summoning feature. The player should have meaningful long-term activities across exploration, character growth, spell mastery, soul collection, ritual crafting, construction, discovery, army stewardship and achievement.

The systems should reinforce one another without collapsing into a single currency or a single linear level track. Each major activity should unlock, supply or improve another activity.

## 3. Interface architecture

Use the Grimoire as the main navigation hub, but keep its sections purposeful and avoid overwhelming players with a flat list.

Recommended information architecture:

- **Grimoire / Codex:** tutorial, reference, discovered knowledge, recipes, spell descriptions and system explanations.
- **Dossier:** player identity, rank, experience, attributes, titles, achievements, progression history and milestones.
- **War Table / Legion:** owned-undead roster, individual status, orders, group management, doctrine and army capacity. This section operates only on Arcanum's own roster and systems.
- **Soul Vault:** soul inventory, qualities, imprints, refinement, storage, conversion and transaction history.
- **Ritual Chamber:** summoning and binding rites, ritual tiers, station requirements, ingredients, costs and confirmation.
- **Arcanum / Spellbook:** schools, spells, mastery, prerequisites, cooldowns, resource costs and loadouts.
- **Bone Forge / Reliquary:** equipment, upgrades, evolution-related crafting and compatible future army upgrades. It must not introduce a competing undead progression model.
- **Sepulchre / Exploration:** discovered structures, locations, relic records, dungeon progress and exploration rewards.
- **Settings / Administration:** explicit player-facing preferences and carefully gated world-owner controls, if later justified.

### Interface rules

1. Show a clear title, concise description, requirements and current state for every selectable feature.
2. Show exact costs and the player's remaining balance before spending.
3. Irreversible choices require a separate review and explicit confirmation.
4. Never charge for opening, browsing or cancelling a menu.
5. Provide consistent Back and Return navigation; avoid dead ends.
6. Use distinct icons with semantic meaning rather than repeating decorative symbols.
7. Keep text readable on narrow Android screens; avoid giant unscrollable forms.
8. Preserve native Bedrock form behavior unless a custom UI can be proven compatible with the exact retail client. A custom UI must never break unrelated ActionForms or ModalForms. Native forms remain the safe fallback.
9. Menus must report unavailable features honestly rather than displaying nonfunctional options.

## 4. Player progression and identity

Maintain separate progression dimensions:

- **Player rank:** broad necromantic standing and access to higher-level systems.
- **School mastery:** independent advancement within each magical discipline.
- **Ritual knowledge:** unlocks more demanding rites and station functions.
- **Exploration knowledge:** records discoveries and unlocks relevant lore or recipes.
- **Achievements and titles:** earned milestones and identity rewards, not substitutes for power progression.

Rank progression should be paced across multiple activities. Avoid making combat grinding the only viable route. Exploration, crafting, spell use and successful rituals may contribute where they naturally fit, with anti-exploit limits and clear feedback.

The Dossier should expose current rank, progress to the next rank, unlocked capabilities, outstanding milestones and a persistent history of major achievements. Do not reset one progression dimension when another advances.

## 5. Soul economy and item lifecycle

Build a coherent economy around the existing Arcanum resource ledger. Keep the current **Soul Essence**, **Necrotic Energy** and **Command Capacity** concepts distinct:

- **Soul Essence:** persistent progression, major unlocks, rituals, refinement and long-term crafting.
- **Necrotic Energy:** active spellcasting and combat magic; regeneration and spending must remain predictable.
- **Command Capacity:** army limit/administrative capacity, not a general-purpose crafting currency.

A future soul-material taxonomy may include raw, refined, arcane, ancient and sovereign grades, but names, acquisition routes, conversion ratios and sinks must be balanced and approved before implementation. Do not add a pile of near-identical items without distinct uses.

Potential economy loops to design and balance:
- Earn soul materials from eligible encounters, exploration and special challenges.
- Refine lower-grade materials at appropriate stations.
- Use refined materials for spell research, rituals, relic crafting and permanent unlocks.
- Track source, sink and transaction outcome so exploits, duplication and accidental loss can be diagnosed.
- Show exact conversion yields and remainder handling before confirmation.

No economy feature should silently delete items or charge twice after an ambiguous API failure. Prefer transactional validation, bounded inventories/records, idempotent operations and explicit rollback rules.

## 6. Magic schools and spell progression

Preserve Arcanum's established schools as the starting taxonomy: **Soulcraft, Necromancy, Death Magic, Blood Magic, Curses and Dominion**.

Each school should have:
- A coherent identity and gameplay role.
- A small, meaningful progression path rather than arbitrary spell unlock spam.
- Clear prerequisites, costs, cooldowns, range, target rules and effects.
- A mastery record independent of player rank.
- Synergies that are legible and bounded; avoid multiplicative stacking exploits.
- Distinct visual/audio language using original Arcanum assets.

Spell acquisition should mix discovery, research, rank requirements and crafted/ritual unlocks. The player should be able to understand why a spell is unavailable. Spell descriptions must match actual behavior.

## 7. Rituals, stations and crafting

Create a purposeful station ecosystem rather than a collection of decorative blocks. Gravebound's reference set suggests distinct work roles for a forge, altar, spire and crucible; Arcanum should redesign their names, appearances, recipes and mechanics to fit its own identity.

Each station needs:
- A distinct function and progression role.
- Clear input/output rules and a documented recipe schema.
- Validation of dimension, distance, ownership where relevant, ingredients and player state.
- A preview of costs and outputs before commitment.
- Safe cancellation and no item loss on invalid input.
- A meaningful upgrade path, if upgrades are supported.

Rituals should be tiered by knowledge, station and material requirements. Rituals should not be disguised crafting recipes: use them for consequential actions such as binding, awakening, refinement, research or major unlocks. Communicate duration, interruption behavior, costs and failure outcomes before starting.

## 8. Exploration, structures and world content

Build exploration as a repeatable but not monotonous progression pillar. Planned Arcanum locations include **Ancient Crypts, Ritual Chambers, Necromancer Fortresses and Haunted Graveyards**.

For each structure family, define:
- World-generation or placement strategy compatible with the target Bedrock version.
- Biome, terrain, spacing and dimension constraints.
- Exterior silhouette and interior navigation identity.
- Encounter and hazard design without borrowing Gravebound creatures.
- Loot tables and progression relevance.
- Discovery/completion tracking and repeat-visit behavior.
- Performance limits and protection against excessive structure density.

Rewards should support the wider economy: lore, recipes, soul materials, relics, research progress and cosmetic discoveries. Avoid making every structure a simple loot chest. Exploration records belong in the Sepulchre/Codex.

## 9. Relics, equipment and long-term collection

Design relics and equipment as a controlled extension of the soul economy and school progression. Items must have clear rarity, function, acquisition route, compatibility and upgrade ceilings. Avoid stacking many passive bonuses without readable UI or balance caps.

Collection records should track discovered relics, recipes and knowledge without requiring the player to carry every item. If equipment affects undead, it must integrate with Arcanum's existing ownership and progression architecture rather than introduce a separate command or evolution system.

## 10. Audio-visual identity and feedback

Adopt the design principle of strong, consistent feedback, not Gravebound's specific assets:
- High-fantasy occult palette with restrained violet, soul-blue, ash, bone and warm ritual accents.
- Distinct visual language for each school and station.
- Spell cast, impact, ward, binding and ritual-completion feedback.
- Rank/milestone feedback that is visible but not noisy.
- Sound cues for success, failure, unlocks and irreversible confirmation.
- Particle budgets and update throttles suitable for Android performance.

All assets must be newly authored for Arcanum. Visual effects must communicate state and must not obscure combat or reduce visibility.

## 11. Persistence, ownership and exploit resistance

Extend the existing versioned player profile/resource ledger and world registry; do not create parallel stores.

Requirements:
- Version every persistent schema and define migrations.
- Validate data on read; preserve malformed/unrecognized data for diagnosis instead of overwriting it.
- Use stable player identity, not display names.
- Bound collection sizes, registries, transient contribution maps and event queues.
- Make rewards and purchases idempotent where possible.
- Deduplicate death/reward events and prevent PvP, passive-target or self-generated loops where relevant.
- Keep server authoritative for ownership, costs, unlocks and progression.
- Handle offline players and dimension changes deliberately.
- Never make an unverified persistence assumption.

## 12. Engineering and release discipline

Carry forward Gravebound's useful engineering lessons, but use Arcanum's own security assurance pipeline and approved stable APIs.

Release blockers should include:
- JSON/schema/manifest/dependency/UUID validation.
- Identifier and reference integrity across behavior and resource packs.
- Missing textures, geometry, animation, sound, localization or controller references.
- Invalid language files and malformed text.
- Unsupported Molang queries or preview-only Script API usage.
- Unsafe paths, duplicate archive entries and malformed packages.
- Regression tests for economy transactions, persistence, ownership, menus and progression.
- Mojang Creator Tools validation with an exact, reviewed warning baseline.
- Deterministic packaging and artifact hash recording.

Static checks are not Android runtime acceptance. The exact packaged artifact must be imported into the target retail Bedrock version and tested in a copied world. Verify pack activation, startup logs, UI navigation, purchases, persistence across relog, structures, spells, audio/particles and absence of new Content Log errors. Never label a feature Android-tested without that test.

## 13. Delivery phases

### Phase A — design consolidation
- Reconcile this blueprint with Arcanum's existing Project Brief, Roadmap, Player System, Magic System, Army System and current implementation.
- Mark each feature **implemented**, **partially implemented**, **designed**, **deferred** or **rejected**.
- Identify overlaps and conflicts before changing code.
- Preserve existing working behavior.

### Phase B — interface and progression
- Finalize Grimoire information architecture and mobile-safe form flows.
- Complete Dossier and player progression records.
- Define school mastery, spell unlock and ritual knowledge schemas.

### Phase C — economy and stations
- Finalize soul-material taxonomy and all sources/sinks.
- Design station recipes and transactional ritual flows.
- Add tests for costs, cancellation, retries, malformed state and duplication.

### Phase D — exploration and world
- Specify structure generation, loot, discovery tracking and performance limits.
- Implement one structure family at a time with tests and original Arcanum assets.

### Phase E — content depth and polish
- Add relic collection, achievements, titles, sound and visual feedback.
- Balance cross-system progression and resource loops.
- Complete Android acceptance against the exact release artifact.

## 14. Explicit exclusions and safeguards

- No Gravebound undead roster or creature content, in any form.
- No Gravebound code or asset copying.
- No replacement of Arcanum's current foundation with a parallel framework.
- No speculative features marked as implemented.
- No mass implementation before design conflicts and API compatibility are resolved.
- No Android test deferred until after a release is called complete; it is a required final acceptance gate.

## 15. Source-reference notes

This blueprint was informed by the non-roster design and engineering material in Gravebound v2.42.31 and its v2.42.14 source archive, including the interface style guide, Grimoire compatibility audit, build instructions, release gate, changelogs and Android acceptance checklist. Creature/roster materials were intentionally excluded from the design transfer.

Arcanum's current player, magic, army and security specifications remain authoritative for already-defined Arcanum behavior. This document extends their design direction; it does not silently supersede existing mechanics or numerical balance decisions.


## 16. Reconciliation with the current Arcanum implementation

The companion document `docs/SYSTEM_STATUS_AND_IMPLEMENTATION_PLAN.md` is the implementation-status snapshot and ordered delivery plan. It separates implemented repository behavior from design proposals and from features that still require live Bedrock acceptance.

The current Arcanum specifications are also reconciled to the code:
- `PLAYER_SYSTEM_SPEC.md` records the actual profile, shared ledger, Necrotic Energy regeneration, Soul Focus, and Soul Drain loop. Player-rank requirements, a Soul Essence earning source, and player status UI remain unfinished.
- `ARMY_SYSTEM_SPEC.md` records the implemented Skeleton Warrior Battle Merit system, its two permanent Champion branches, four evolved branch forms, Legion Resonance, and current limitations.
- `ROADMAP.md` marks completed progression work accurately and orders the remaining development.
- `ARCHITECTURE.md` documents the systems registered by the current script entry point.

Important economy distinction: the current 3-units-per-player and 128-units-per-world limits are registry-enforced capacity rules. There is no spendable Command Capacity field in the player profile. Soul Essence is stored and can be mutated through the ledger, but there is no validated in-world earning source yet. Therefore, no new summon, ritual, station, or unlock costs may depend on Soul Essence until its source and transaction loop are implemented and tested.

The Grimoire's current **Rituals, Schools & Spells** page is informational. The six schools are an established taxonomy, not six implemented mastery trees. Dossier, Soul Vault, Ritual Chamber, full Spellbook, workstations, exploration, structures, relics, achievements, and titles remain planned systems.

Phase A is complete as a documentation reconciliation on this branch. The next implementation order is the companion status document's sequence: player status/Dossier and Grimoire integration; Soul Essence earning economy; player progression and school mastery; rituals and stations; structures and exploration; then collection systems, polish, and exact-artifact Android acceptance. This plan does not authorize changes to working combat, ownership, summoning, branch selection, or asset systems without focused tests.

