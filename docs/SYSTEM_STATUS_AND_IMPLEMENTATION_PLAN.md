# Arcanum of the Dead — implementation status and next sequence

**Baseline:** 0.1.9 merged at `a5966f5c9828b431b38324d030e7f2d7e41f62cf`; this branch prepares 0.1.10 spell loadouts.  
**Target:** Minecraft Bedrock 1.26.70; stable Script API dependencies only.  
**Purpose:** prevent design proposals, merged code, and live-game acceptance from being confused.

A status of **implemented** means the feature exists in the repository and is covered by the relevant automated checks. It does not mean the feature has passed a live Android/Minecraft acceptance test.

## 1. Current status

| System | Status | Verified repository reality |
|---|---|---|
| Public repository, protected main, BP/RP foundation | Implemented | Separate addon repository and pack manifests are present. |
| Security and release pipeline | Implemented | Static assurance, tests, CodeQL, Creator Tools validation, deterministic packaging, and a downloadable release artifact are configured in CI. |
| Player profile | Implemented | Version 4 `arcanum:player_profile`; preserves balances/rank, statistics, achievements, Chronicle, six validated school-mastery tracks, and a bounded idempotent Soul Essence reward-receipt ledger with v1/v2/v3 migrations. |
| Shared resource ledger | Implemented | Soul Essence and Necrotic Energy mutations use the central ledger. |
| Player rank progression | Implemented prototype | Five rank transitions have explicit lifetime Soul Essence, combined school mastery, mastery-spread, and action milestones. Grimoire displays missing requirements and requires a second confirmation. Promotion is free and advances exactly one rank. Thresholds need retail balance testing. |
| Soul Essence economy | First source implemented; balance pending | Naturally spawned hostile kills reward 1 Soul Essence to the top direct player damage contributor (minimum 3 damage), capped at 10 per player per world day. Failed profile credits are queued and retried on join; profile receipts make retries idempotent. No sinks or progression costs exist; live rates are untested. |
| Necrotic Energy loop | Implemented prototype | Starting balance 50, cap 100, passive 2 per 40 ticks for active players. No offline regeneration. Values remain playtest values. |
| Soul Focus and Soul Drain | Implemented prototype | Soul Focus item and recipe; Soul Drain spell with server-side target validation, cost, damage, healing, cooldown, and refund/failure handling. Item icon remains a temporary vanilla texture. |
| Six magic schools and mastery | Implemented foundation | Six independent v4 profile tracks, each 0–1,000, five mastery tiers, and successful-action hooks for Soulcraft, Necromancy, Death Magic, Blood Magic, Curses, and Dominion. Mastery does not yet unlock spells or grant combat bonuses. |
| Grimoire | Expanded prototype | Working Legion pages, summon, inspection, branch selection, targeted and group Follow/Guard/Assault, Recall All (Follow), confirmed individual dismissal, paginated Legion Memorial, resurrection, six-school spellbook, mastery page, rank progression, three-slot spell loadout, and Ritual Chamber navigation. |
| Army ownership and registry | Implemented | Server-owned identity checks, persistent registry, 3 units per player, 128 units per world, and death cleanup. |
| Skeleton Warrior summon and orders | Implemented prototype | Raise Dead uses the Grimoire; no separate craftable summoning/command tokens. AI, home behavior, pathing, and animation still require live validation. |
| Skeleton Warrior Battle Merit | Implemented | Per-unit progression record, thresholds, capped damage/kill/defense awards, notification persistence, and hostile-target exclusions. |
| Skeleton Warrior Champion evolution | Implemented | Exactly two permanent paths: Oathbound Bulwark → Sepulchral Warden; Grave Reaver → Soulrender Knight. Branch selection is explicit and permanent. |
| Evolved Skeleton Warrior forms | Implemented in assets/code | Four dedicated branch forms, plus seven total render states including Standard/Advanced/Elite. Geometry and texture references are present. |
| Legion Resonance and recovery | Implemented prototype | Same-owner registered allies improve recovery and grant bounded effects. This does not generate or multiply Merit. |
| Soulrender cleave | Implemented prototype | Bounded secondary-target sweep; excludes players and Arcanum undead; recursion guard and cooldown. |
| Additional undead recruits | Not implemented | No ranged, caster, or defensive recruit beyond Skeleton Warrior. Do not revive or import the previous addon's roster. |
| Recall, group orders, individual dismissal | Implemented prototype | Recall All is a server-validated Follow order; group commands affect only loaded registered same-owner Skeleton Warriors; individual dismissal confirms permanent loss and rolls back registry removal when entity removal fails. |
| Legion Memorial and resurrection | Implemented prototype | Up to 64 persistent owner-scoped death records; Grimoire restoration preserves the unit's progression and branch, costs 25 Necrotic Energy, and uses a recoverable memorial-to-registry commit. Live runtime testing remains outstanding. |
| Equipment upgrades and formations | Not implemented | Future army-management systems; not yet represented as working UI options. |
| Player HUD, Dossier, status/progression UI | Partial | The Grimoire displays rank requirements, rank readiness, resources, army count, lifetime activity counters, eight achievements, and the latest 12 Chronicle events. No persistent HUD is implemented. |
| Ritual tiers and ritual framework | First prototype implemented | Enchanting Table station detection, Soul Convergence (material-to-Necrotic Energy), Crypt Ward (Resistance I), ingredient checks, persistent per-player cooldowns reserved before ingredient consumption, and in-session rollback. Crash journals, custom station blocks, and multi-stage rituals remain outstanding. |
| Workstations and expanded crafting | Not implemented | No dedicated forge/altar/crucible/spire station ecosystem. Soul Focus has one crafting recipe. |
| Structures and world generation | Not implemented | Ancient Crypts, Ritual Chambers, Necromancer Fortresses, and Haunted Graveyards are planned only. |
| Exploration records and rewards | Not implemented | No discovery/completion ledger or structure reward loop. |
| Achievements, Chronicle, and titles | Implemented foundation | Eight persistent achievements, four successful-action event types, a bounded 32-entry event history, and eight rank/achievement-earned titles with persistent active-title selection. Relics and broader collection remain unimplemented. |
| Android/Minecraft runtime acceptance of current build | Not yet verified | Automated checks and Creator Tools validation are not a substitute for importing and testing the exact current artifact in retail Bedrock. |

## 2. Canonical mechanics that must not be regressed

### Player resources

- Soul Essence is a persistent player-profile balance. The first bounded source is 1 per eligible natural hostile kill, with a 10-per-world-day player cap. No sinks or costs exist yet.
- Necrotic Energy is the active spellcasting resource, with the current prototype values documented in `MAGIC_SYSTEM_SPEC.md`.
- The current 3-unit/player and 128-unit/world limits are registry-enforced army caps. They are not a spendable Command Capacity field in the player profile.
- All future costs must use the shared ledger. No parallel resource stores or direct balance mutation.

### Skeleton Warrior advancement

Battle Merit ranks are Standard (0), Advanced (100), Elite (300), Champion (650), and Legendary (1,000 plus a selected Champion branch).

Champion offers exactly two permanent paths:
1. Oathbound Bulwark → Sepulchral Warden (defensive).
2. Grave Reaver → Soulrender Knight (offensive).

There is no third Champion branch, generic Champion form, or separate Legendary choice. A Champion with no selected branch retains the Elite appearance and base Elite stats. A branch selection locks permanently; the Legendary stage is the end form of that same branch.

See `ARMY_SYSTEM_SPEC.md`, `UNDEAD_BATTLE_MERIT.md`, `UNDEAD_LEGION_BONUSES.md`, and `ENTITIES/SKELETON_WARRIOR.md` for exact thresholds, award limits, stats, effects, render mapping, and exclusions.

## 3. Next implementation sequence

### Step 1 — player-facing information and Grimoire integration

Completed in 0.1.4: v2 profile migration, successful-action statistics, eight achievements, a 32-event Chronicle, and Dossier/Chronicle navigation. 0.1.5 adds v3 mastery migration, six school tracks, a five-tier mastery ladder, four additional craftable spell foci, and spellbook/mastery navigation. 0.1.6 adds multi-unit commands, Recall All (Follow), and confirmed individual dismissal. 0.1.7 upgrades profiles to v4 and adds recoverable, idempotent Soul Essence credits. 0.1.8 adds the persistent Legion Memorial and progression-preserving resurrection. 0.1.9 adds free, milestone-gated player-rank promotions. 0.1.10 adds persistent three-slot spell loadouts and cast-time enforcement. 0.1.11 adds eight achievement/rank-earned player titles and persistent active-title selection. The Chronicle grants no player-rank XP and introduces no costs. Player-rank promotions use separate explicit milestone checks.

The Dossier now exposes active title, rank requirements, Soul Essence, Necrotic Energy, registered army count, four lifetime counters, eight achievements, and the latest 12 events. Rank thresholds remain provisional pending retail balance testing. Preserve the working Legion and spellbook flows while expanding Grimoire navigation.

Acceptance conditions:
- No new resource costs.
- No duplicated player profile or resource store.
- Native Bedrock forms remain usable on narrow Android screens.
- Opening, browsing, and cancelling never spend resources.
- Unavailable features are clearly labeled and cannot be activated as fake options.

### Step 2 — Soul Essence source and economy balancing

The first bounded source is implemented: natural hostile kills, direct player damage participation, top-contributor attribution, one reward per entity, and a 10-per-player-per-world-day cap. The next work is live testing of reward rates and edge cases, then deciding progression sinks. Do not add costs until acquisition rates are measured. All future purchases must use validated server-authoritative ledger transactions.

Acceptance conditions:
- No PvP, passive-mob, self-generated, duplicate-death, or multi-trigger reward exploits.
- No double charge on retries or ambiguous API failures.
- Source and sink rates are documented and playtested.
- Failed and cancelled purchases do not lose materials.

### Step 3 — player progression and magic mastery

The 0.1.5 release implements v3 schema migration, six independent school tracks, five mastery tiers, and six school actions (Soul Mend, Raise Dead, Soul Drain, Sanguine Bolt, Withering Hex, and Legion Rally). It leaves mastery-gated unlocks and combat bonuses disabled. Next balance the provisional rank requirements, then implement mastery-gated spell progression and a loadout system.

Acceptance conditions:
- Player rank and school mastery remain separate dimensions.
- No hidden rank resets or irreversible changes without confirmation.
- Every spell's actual behavior matches its description, cost, cooldown, range, and target rules.
- Mastery bonuses have explicit stacking caps and tests.

### Step 4 — ritual framework and stations

Specify ritual phases, input requirements, duration, interruption, cancellation, and outcome semantics. Design original Arcanum stations with clearly separated jobs; do not copy Gravebound block models, textures, recipes, identifiers, code, or visual designs.

Acceptance conditions:
- Validate station, range, dimension, ingredients, player state, and ownership where required.
- Preview costs and outputs before commitment.
- Cancellation and failed validation preserve all inputs.
- Durable operations are idempotent and recover safely after interruption/relog.

### Step 5 — structures and exploration

Implement one structure family at a time, starting only after generation, placement, loot, discovery records, repeat visits, and performance limits are specified. Use Arcanum-native encounter content and original assets.

Acceptance conditions:
- No excessive structure density or unbounded ticking logic.
- Discovery/completion rewards are deduplicated.
- Structure generation cannot overwrite protected or invalid terrain unexpectedly.
- Exploration progress is persistent, bounded, and visible in the Codex/Dossier.

### Step 6 — collection systems and polish

Add relics, achievements, titles, collection records, audio, and visual feedback as integrations of the same progression and persistence architecture. Avoid passive-stat stacking without readable descriptions and balance ceilings.

### Step 7 — final acceptance

Run the complete repository checks, Creator Tools validation, package-integrity checks, and then import the exact artifact into the target retail Bedrock build on Android. Record game version, artifact hash, test world, logs, pack activation, Grimoire use, spells, summoning, orders, evolution, progression persistence, and multiplayer findings. Do not mark runtime acceptance complete based on CI alone.

## 4. Non-negotiable project boundary

Arcanum may take inspiration from Gravebound's broad non-roster systems philosophy: a full Grimoire experience, connected soul economy, layered progression, magic schools, rituals, stations, exploration, structures, identity/collection systems, and disciplined release engineering.

Arcanum must not reuse Gravebound's undead roster or any creature-specific concepts, code, identifiers, models, textures, geometry, animations, controllers, spawn content, or other creature assets. Arcanum's creatures and their gameplay/visual identities must be independently designed.

The current Arcanum foundation remains authoritative for its existing behavior. This status map is a snapshot, not permission to rewrite or replace working systems.