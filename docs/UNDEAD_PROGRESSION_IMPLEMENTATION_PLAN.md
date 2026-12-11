# Undead Progression — Implementation Roadmap

**Status:** Staged implementation in progress. PR A adds the progression data foundation; PRs B–F remain planned.  
**Design source:** [Undead Rank and Evolution Progression](UNDEAD_PROGRESSION_SPEC.md)  
**First reference unit:** Tier 1 Skeleton Warrior  
**Runtime target:** Minecraft Bedrock 26.70, stable `@minecraft/server` 2.12.0 and `@minecraft/server-ui` 2.4.0.

## 1. Non-negotiable architecture rules

1. **One individual, one progression record.** Rank, Battle Merit, pending notices, and evolution choice belong to a specific undead entity. Two Skeleton Warriors can be at different ranks and on different branches.
2. **Keep player progression separate.** The player's Necromancer rank and resource ledger do not set undead rank. Battle Merit is not spendable Soul Essence or Necrotic Energy.
3. **Keep the existing army registry authoritative for ownership/capacity.** Its current world-level schema records entity and owner IDs. Do not turn it into a second progression database or bypass its validation.
4. **Server-authoritative transitions.** Damage credit, rank advancement, branch selection, stat changes, and variant changes are decided by server scripts and validated against engine tame ownership, the custom owner ID, and army registry membership.
5. **Preserve the entity identity.** Evolution must not despawn and replace the unit. Its entity ID, tame owner, command mode, and army registry membership must survive every rank and branch transition.
6. **No silent resets.** Invalid or unsupported progression data fails closed. Never reset a Champion/Legendary unit to Standard or erase a chosen branch because a read/write failed.
7. **Visual evolution is mandatory.** Every rank must visibly improve. The Champion branch changes the unit's silhouette and equipment, not just its texture or stats. Legendary forms need their own distinct geometry, textures, and animation treatment.

## 2. Progression record and ownership integration

Add a dedicated progression service, proposed file:

`behavior_pack/Arcanum_BP/scripts/core/undead-progression.js`

Use one bounded versioned entity dynamic property:

`arcanum:undead_progression`

Proposed payload:

- `schemaVersion`
- `baseTier` (for this unit: `tier_1`)
- `rank` (`standard`, `advanced`, `elite`, `champion`, `legendary`)
- `battleMerit` (bounded cumulative integer, 0–1000)
- `evolutionPath` (null before the Champion choice, then one immutable branch ID)
- `pendingNotifications` (bounded list of rank-transition notices not yet delivered)
- `encounterLedger` (to be added in PR B for bounded deduplication/contribution state)
- `abilityState` (to be added with the abilities that need persistent cooldown/once-per-encounter state)

Do not persist derived values such as max health or damage as independent truth. Rank and branch configuration is the source of truth; current stats are applied from that configuration. This prevents stored stats drifting away from rank.

### Initialization and failure behavior

- New Skeleton Warriors receive Tier 1 / Standard / 0 Merit / no evolution after they are spawned and ownership is bound, before the summon is fully committed to the army registry.
- If progression initialization or persistence fails, remove the just-spawned entity and do not leave an unregistered unit behind.
- Existing pre-progression Skeleton Warriors with no progression property are initialized as Tier 1 / Standard / 0 Merit once. This is a safe baseline because the prior build had no implemented undead rank state.
- A malformed, oversized, or unsupported existing progression property is not overwritten. The unit remains owned and registered, but progression-changing actions are disabled and a clear error is logged/notified.
- Validate exact object keys, integer ranges, known rank/path identifiers, list bounds, string lengths, and schema version.
- Keep the data compact. Bound the encoded string size and the number of tracked encounter records before every write.

The current entity and world APIs support per-entity dynamic properties. The progression property is separate from the current `arcanum:army_registry`; no player-profile schema change is needed.

## 3. Battle Merit event pipeline

Proposed service responsibilities:

- Subscribe to `world.afterEvents.entityHurt` and `world.afterEvents.entityDie`.
- Credit damage only when the event's damaging entity resolves to a valid, registered, owned Arcanum undead and the hurt entity is an eligible hostile monster.
- Use the actual event damage and damage-source attribution; never award for attempted damage, proximity, time alive, passive following, or damage received.
- Initially accept the `monster` type family and exclude `arcanum_undead` and `player`. Keep this rule centralized so the supported target policy can be reviewed in one place.
- Record per-undead contribution against each unique hostile entity so caps, kill participation, and defense bonuses survive repeated events and script reloads.
- Only prune an encounter record when it is conclusively closed or the target has died; if the bounded ledger is full and safe pruning is impossible, fail closed for new awards rather than evicting active anti-farm state.
- Give a kill-participation bonus only to units that reached the minimum contribution threshold. Do not award every nearby summon a kill.
- Track a recent hostile attacker when that entity damages the summoner. A unit earns the defense bonus only when it subsequently contributes damage to that same attacker within the specified window.
- Provide one internal award function for future successful support/control abilities. It requires an explicit event key, target, cooldown, and a successful effect result. It must not be callable with arbitrary values from a client/UI event.

### First-pass Battle Merit values

| Contribution | Merit | Safety cap |
|---|---:|---|
| Actual damage | 1 per 3 damage | 6 per undead per hostile |
| Kill participation | +2 | Requires at least 25% of target max health contributed |
| Defending summoner | +2 | Once per hostile encounter; attack must have hurt summoner within 10 seconds |
| Verified role-specific support | Ability-defined | Effect-key and cooldown deduplication required |

Maximum initial award: **10 Merit per undead per hostile encounter**. Players, owners, allied/summoned undead, passive entities, and non-combat entities award zero. No PvP Merit is included.

## 4. Automatic rank transition and notices

Progression thresholds are cumulative:

| Rank | Total Merit |
|---|---:|
| Standard | 0 |
| Advanced | 100 |
| Elite | 300 |
| Champion | 650 |
| Legendary | 1,000 |

Implementation flow after each validated award:

1. Read and validate the progression record.
2. Calculate the new cumulative Merit and next rank.
3. If it crossed one or more thresholds, advance through each newly earned rank in order.
4. Persist the new rank, Merit, variant target, and notice queue before sending chat.
5. Deliver notices to the online owner. If offline, retain them with the undead and deliver when that unit is next loaded while the owner is online or when the Grimoire resolves that unit.
6. Persist delivery acknowledgement and suppress duplicate event callbacks.

An unbranched Champion may continue earning Merit but cannot become Legendary until the player chooses a branch. When the player confirms a branch, if that unit already has 1,000 Merit, it transitions to that branch's Legendary form immediately.

**Delivery guarantee:** prevent duplicate notifications during normal repeated events and retain undelivered notices. As with any chat-plus-persistence workflow, a shutdown between sending and saving the acknowledgement can cause a repeat; do not claim mathematically exact-once delivery across an unexpected process crash.

## 5. Rank configuration, stats, and abilities

Add a single rank/branch configuration table, proposed file:

`behavior_pack/Arcanum_BP/scripts/core/undead-progression-config.js`

It provides the Skeleton Warrior's baseline stats, rank thresholds, rank stats, ability IDs, variant IDs, branch profiles, and Legendary destinations. The Grimoire reads the same configuration for descriptions; do not duplicate stat tables in UI handlers.

### Skeleton Warrior starting values

| State | Health | Melee | Speed |
|---|---:|---:|---:|
| Standard | 32 | 6 | 0.25 |
| Advanced | 38 | 7 | 0.25 |
| Elite | 46 | 8 | 0.26 |
| Champion (unbranched) | 56 | 10 | 0.27 |
| Oathbound Bulwark | 72 | 9 | 0.24 |
| Sepulchral Warden | 96 | 12 | 0.23 |
| Grave Reaver | 50 | 14 | 0.30 |
| Soulrender Knight | 64 | 18 | 0.32 |

These are design targets pending in-game balance. A stat increase should preserve the unit's current health percentage rather than fully healing it for free on every rank-up. Any ability that directly changes player/ally damage or target acquisition must be separately tested for ownership and friendly-fire safety.

### Entity state mapping

Keep one entity identifier, `arcanum:skeleton_warrior`. Add a finite server-controlled variant mapping:

| Variant | Form |
|---:|---|
| 0 | Standard |
| 1 | Advanced |
| 2 | Elite |
| 3 | Champion (unbranched) |
| 4 | Oathbound Bulwark |
| 5 | Grave Reaver |
| 6 | Sepulchral Warden |
| 7 | Soulrender Knight |

The server applies the corresponding component group/entity event for stats and combat behavior, then updates the visual variant. Rank/path record remains the canonical saved truth; the numeric variant is a derived presentation/gameplay selector and must be reconciled from the saved record on entity load.

Preserve the existing command-mode groups (Follow, Guard, Assault). Progression groups and command groups must be composable: changing rank must not silently reset the owner's command, and changing command must not undo rank stats or branch abilities.

## 6. Grimoire evolution UI

The Grimoire remains the only place the player chooses a Champion branch.

### Entry and unit selection

- Change the recruit display from the stale label `Skeleton Warrior (Initiate)` to **Skeleton Warrior — Tier 1 / Standard**.
- Show a distinct **Evolution Available** entry when the player is targeting a verified owned Champion within 10 blocks, using the existing look-at-target interaction pattern. This resolves multiple identical Skeleton Warriors to one specific entity and avoids ambiguous selection.
- Display its name, species, current rank, Merit, and whether a branch has already been chosen.
- The entry is hidden for Standard, Advanced, Elite, Legendary, unowned, unregistered, invalid, or corrupt-state targets.

### Two-choice comparison page

Use two ActionFormData branch buttons with dedicated custom resource-pack portrait icons. Show a concise comparison in the page body: branch name, combat role, Champion stats, Legendary destination, and signature ability. Bedrock's standard ActionFormData supports resource-pack images on buttons, but the buttons are presented as a list rather than a free-form two-column card layout.

Selecting either branch opens its detailed profile page with:
- Champion-form portrait and Legendary preview portrait.
- Branch identity, combat role, and visual description.
- Health, damage, speed, and defensive/offensive specialization.
- Signature ability and passive behavior, including trigger and cooldown summary.
- The Legendary form name and what changes at the final rank.

The player then confirms the selected branch on a separate confirmation page. Cancel/back leaves the undead at Champion with its choice still pending. Confirmation calls a server service that revalidates the player, entity, distance/target, tame owner, custom owner, registry membership, Champion rank, unselected path, and progression data before persisting the branch exactly once.

If the selected unit has already accumulated 1,000 Merit, the same committed operation applies its Legendary state after the branch is saved.

## 7. Visual and animation deliverables

The Skeleton Warrior requires eight presentation states: Standard, Advanced, Elite, unbranched Champion, both evolved Champion forms, and both Legendary forms.

- Add each geometry and texture to the client entity's declared assets.
- Add a render-controller geometry/texture array keyed by the server-controlled variant.
- Add rank-specific equipment silhouettes and surface detail, not just recolors.
- Create distinct branch equipment: tower shield and heavy armor for Oathbound; two-handed greatblade and aggressive profile for Grave Reaver.
- Legendary forms receive unmistakably different silhouettes, ornamentation, soul effects, and signature animations.
- Reuse idle/walk foundations where the skeleton rigs are compatible, but give Counterstrike, Aegis/ward behavior, Sundering Lunge, and Reaping Arc their own animation/animation-controller states as needed.
- Validate every geometry bone name against animation references. If a form uses a different rig, it needs compatible animation wiring rather than assuming the base skeleton animation works.
- Add dedicated Grimoire branch portraits and preview images. These are UI assets separate from in-world entity textures.

## 8. Planned implementation pull requests

### PR A — Progression data foundation

**Implementation branch:** `feature/undead-progression-data`

**Implemented in this PR:**
- Add `core/undead-progression.js` with a versioned per-entity dynamic-property schema, exact-shape validation, rank/merit consistency checks, bounded serialized size, read/write verification, and safe initialization.
- Store base tier, individual rank, cumulative Merit, optional immutable evolution path, and bounded pending rank notices.
- Initialize newly summoned Skeleton Warriors as Tier 1 / Standard after ownership binding and before army registry commit. If initialization or write verification fails, remove the new entity and do not register it.
- Keep the existing army registry unchanged as the ownership/capacity authority.
- Add automated tests for defaults, valid/invalid states, bounds, unsupported versions, malformed/oversized storage, read/write failures, existing-record preservation, and summon rollback.

**Deliberately deferred to later PRs:** legacy loaded-entity migration hooks, Merit/encounter ledgers, automatic rank transitions, chat notice delivery, and branch selection. PR A does not award Merit or change ranks during gameplay.

### PR B — Battle Merit and automatic rank-ups
- Add hostile type-family policy and hurt/death attribution.
- Add contribution ledger, per-encounter caps, owner-defense window, and role-action award API.
- Add cumulative rank transitions, pending chat notices, and offline notice delivery.
- Add tests for every merit source, all exclusions, duplicate callbacks, caps, multiple units, owner identity, offline/online notices, reload persistence, and every threshold edge.

### PR C — Server-side form states and ability progression
- Apply rank/branch-specific stats and server entity events.
- Preserve command-mode groups when progression changes.
- Implement Shield Brace, Counterstrike, Gravebound Resolve, Aegis Intercept, Sundering Lunge, Eternal Bastion, and Reaping Arc with server-owned cooldowns and target filters.
- Test current health handling, damage attribution, friendly-fire prevention, ability cooldown persistence, and every state transition.

### PR D — Grimoire evolution interaction
- Correct the Tier 1 / Standard UI label.
- Add Champion-targeted Evolution Available action.
- Add the two portrait choice buttons, detailed profile pages, confirmation, and back/cancel behavior.
- Revalidate ownership and rank at commit time; add tests for unowned units, invalid entities, stale forms, duplicate confirmation, multiple identical units, and already-Legendary Merit at selection.

### PR E — Entity visuals and animations
- Add the eight visual states, geometry/texture arrays, dedicated UI portraits, and animation/controller wiring.
- Run Creator Tools and asset-reference checks. Review all form silhouettes and texture readability at Minecraft gameplay scale.
- Add static assertions ensuring each state maps to an existing geometry, texture, and animation/controller set.

### PR F — Integration hardening
- Run full security audit, Python and JS tests, JSON validation, Creator Tools, deterministic packaging, and CodeQL.
- Review dynamic-property sizes, per-tick cost (avoid per-tick full-army scans), event subscription uniqueness, registry bounds, corrupted-save behavior, and multiplayer ownership.
- Keep Android/Minecraft runtime testing until after all automated and static checks are green.

## 9. Required automated test matrix

At minimum:

- Progression default, exact schema, bounds, invalid version, oversized JSON, malformed JSON, failed reads/writes, and safe legacy initialization.
- Every merit award calculation, fractional damage accumulation, per-target cap, total cap, kill participation minimum, owner-defense window, support-action cooldown, and target exclusions.
- Two or more undead attacking the same hostile; one undead attacking many hostiles; repeated hurt events; script reload mid-encounter; target death; full encounter ledger behavior.
- Exact threshold boundaries at 99/100, 299/300, 649/650, and 999/1000.
- Champion branch pending state, cancel/back, permanent branch lock, Legendary upon selecting after 1,000 Merit, and repeated/stale confirmation.
- Offline notice queue, notice deduplication, later delivery, and the documented crash window.
- Stat transition preserves command mode and ownership; health percentage is preserved; variant is reconciled on entity load.
- Every variant resolves to the intended geometry, texture, and animation mapping.
- Multiplayer: owner can view/choose; stranger cannot; owner remains excluded as a hostile player; nearby unprovoked players are not targeted or credited.

## 10. Work order and release gate

The implementation order is **PR A → PR B → PR C → PR D → PR E → PR F**. Each pull request must pass its relevant regression tests and the repository's mandatory release-security gate before the next layer is built on it.

The Android/Minecraft installation test is the final stage. It must cover summon and persistence, combat merit, each rank transition, rank chat notifications, each branch's visual/behavioral transformation, Legendary transformation, Grimoire portraits/details, multiplayer owner checks, and reload/rejoin persistence.

Until that final device/world test passes, automated success must be described as static/automated validation only—not proof that every form and ability works in Minecraft.


## 11. API references checked for this plan

- Microsoft Learn — [Entity dynamic properties](https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/entity?view=minecraft-bedrock-stable): entity-level dynamic property read/write and byte-count inspection.
- Microsoft Learn — [EntityHurtAfterEvent](https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/entityhurtafterevent?view=minecraft-bedrock-stable): actual damage amount, hurt entity, and damage source.
- Microsoft Learn — [EntityTypeFamilyComponent](https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server/entitytypefamilycomponent?view=minecraft-bedrock-stable): checking type-family membership from the server script.
- Microsoft Learn — [ActionFormData](https://learn.microsoft.com/en-us/minecraft/creator/scriptapi/minecraft/server-ui/actionformdata?view=minecraft-bedrock-stable): buttons accept resource-pack icon paths.
- Microsoft Learn / Mojang samples — [Render controller documentation](https://github.com/MicrosoftDocs/minecraft-creator/blob/main/creator/Documents/Animations/AnimationRenderController.md): geometry, texture, and material arrays can select visual assets using Molang queries such as `query.variant`.

These references validate the planned API approach; they do not replace Creator Tools or Minecraft runtime testing against the project's exact Bedrock 26.70 build and pinned stable module versions.
