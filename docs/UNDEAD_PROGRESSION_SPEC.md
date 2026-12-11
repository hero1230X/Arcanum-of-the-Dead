# Undead rank and evolution progression

**Status:** Design proposal — no gameplay implementation in this document.  
**Implementation roadmap:** [Undead Progression Implementation Plan](UNDEAD_PROGRESSION_IMPLEMENTATION_PLAN.md)  
**Scope:** Universal undead progression rules, with the Tier 1 Skeleton Warrior as the first complete example.

## 1. Core model: tier, rank, and evolution are separate

Every undead has three distinct progression properties:

- **Base tier** defines the species' starting power, baseline stats, abilities, and complexity. The Skeleton Warrior is **Tier 1**.
- **Rank** records an individual undead's earned development. Every undead uses the same universal rank names and order.
- **Evolution path** is the species-specific branch chosen by the player after that individual reaches Champion.

The universal rank ladder is:

| Rank | Meaning |
|---|---|
| Standard | The undead's baseline form for its base tier. |
| Advanced | First automatic performance advancement; visibly improved equipment and capability. |
| Elite | Stronger specialist form with another meaningful ability and visual upgrade. |
| Champion | Peak of the original species identity; unlocks the species' two evolution choices. |
| Legendary | Final form of the chosen evolution branch; reached through further automatic performance advancement. |

A Tier 1 undead can reach Legendary. Base tier does not cap its rank. A higher-tier undead may begin with stronger stats or more complex abilities, but it still follows the same five-rank ladder.

Player Necromancer progression is independent. Player rank, Soul Essence, and Necrotic Energy do not directly grant undead ranks or serve as undead rank-up costs.

## 2. Advancement and player notifications

### Automatic rank-ups

- Advancement is earned from the individual undead's own performance.
- When the next rank threshold is met, the rank changes automatically. The player does not need to open the Grimoire, approve the rank-up, or spend a resource.
- Every rank-up produces one clear chat notification naming the undead and its new rank.
- Champion produces a special notification that an evolution choice is now available in the Grimoire.
- Legendary notification includes the selected branch's final-form name.
- Notifications are deduplicated by undead identity and rank transition. If the owner is offline when advancement occurs, the notice is queued in that undead's saved progression record and delivered when that undead is next loaded while its owner is online or when a Grimoire progression interaction resolves it. Delivery state is saved; normal repeated events must not create duplicate notices. A crash between sending a chat message and persisting its delivery acknowledgement may cause one repeat, which is preferable to losing the notice.

Example messages:

- `[Grimoire] Your Skeleton Warrior has advanced to Advanced.`
- `[Grimoire] Your Skeleton Warrior has reached Champion. An evolution choice is available in the Grimoire.`
- `[Grimoire] Your Skeleton Warrior has ascended to Legendary: Sepulchral Warden.`

### Individual identity and persistence

Progress belongs to each undead instance, not to the species globally and not to the player profile. Two Skeleton Warriors can therefore have different ranks, merit totals, and evolution paths.

The implementation must persist, validate, and version each unit's progression state in a bounded entity dynamic property. Corrupt or unsupported state must fail safely; it must not silently reset an experienced undead to Standard or erase a selected evolution. The existing world army registry remains the ownership/capacity authority and must not be repurposed as a second progression database. The server must verify engine tame-owner identity, custom owner identity, and registry membership before applying an evolution; it must never trust client-supplied entity identifiers.

## 3. Performance system: Battle Merit

**Battle Merit** is an internal progression score, not a spendable currency or inventory item. It belongs to one undead instance and is never transferred to the player.

### Proposed cumulative thresholds

These are first-pass tuning targets, not final balance values:

| Rank reached | Total Battle Merit |
|---|---:|
| Advanced | 100 |
| Elite | 300 |
| Champion | 650 |
| Legendary | 1,000 |

### Proposed merit awards

Battle Merit is awarded for verified contribution, not simply being present in a fight:

- **Effective damage:** 1 Merit per 3 points of actual damage dealt, retaining fractional damage between events. Damage contribution is capped at 6 Merit per undead per hostile target encounter.
- **Kill participation:** +2 Merit when the hostile target is defeated and that undead contributed at least 25% of its maximum health during that encounter. This rewards meaningful assists without giving full kill credit to every unit that merely touched the target.
- **Summoner defense:** +2 Merit once per hostile target encounter when the undead damages an eligible hostile that damaged its summoner within the preceding 10 seconds.
- **Role-specific support:** future support or control undead may earn Merit only when a scripted ability successfully produces its intended effect on an eligible target. Each effect must have a cooldown and a deduplication key; repeatedly attempting an ability or applying an effect with no meaningful result awards nothing.

The total award is capped at 10 Merit per undead per hostile encounter. These values intentionally create a clear ceiling even against high-health bosses. They are provisional pacing values, not final balance.

The initial eligible-target rule follows the same classification as the Skeleton Warrior's combat AI: entities in the `monster` type family, excluding the `arcanum_undead` family. Players, the summoning owner, allied or summoned undead, passive creatures, and non-combat entities do not generate Battle Merit. PvP progression is excluded until a separate policy is designed.

The combat event pipeline must use the actual `EntityHurtAfterEvent.damage` amount and `damageSource.damagingEntity` attribution where available. Engagement credit, damage caps, kill participation, and defense bonuses must be persisted/deduplicated so repeated callbacks or script reloads cannot repeatedly award the same contribution. If target attribution or saved state is unavailable or corrupt, the event fails closed and awards no Merit.

No Merit is awarded for time alive, following the player, taking damage without performing a defensive action, passive proximity, attacking an invulnerable target, or attacking another player. Thresholds and award values must be play-tested and tuned.

### Champion and pending evolution

Reaching 650 Merit automatically grants Champion and unlocks the branch choice. The player may choose immediately or later. An unchosen Champion remains Champion and keeps accumulating valid Battle Merit. If it has already reached 1,000 Merit when the player finally chooses a branch, it becomes that branch's Legendary form immediately after the choice is successfully committed.

## 4. Tier 1 example: Skeleton Warrior

**Identifier:** `arcanum:skeleton_warrior`  
**Base tier:** Tier 1  
**Core role:** frontline protector and first summonable undead  
**Current Standard baseline:** 32 health, 6 melee damage, 0.25 movement speed, 28-block follow range, 1.2-second melee attack interval.

The following stat values and ability names are proposed starting targets. They must be checked against the current entity definition and adjusted after controlled in-game balance testing.

### Standard-to-Champion track

| Rank | Proposed health | Proposed melee damage | Proposed speed | Ability progression |
|---|---:|---:|---:|---|
| Standard | 32 | 6 | 0.25 | **Sword Guard:** current sword combat, summoner protection, and Follow / Guard / Assault orders. |
| Advanced | 38 | 7 | 0.25 | **Shield Brace:** braces while holding position or guarding, briefly reducing incoming melee damage. |
| Elite | 46 | 8 | 0.26 | **Counterstrike:** a successful brace empowers its next melee hit with a cooldown-limited counterattack. |
| Champion (unbranched) | 56 | 10 | 0.27 | **Gravebound Resolve:** reacts to a nearby threat against its summoner with a short defensive surge. Unlocks the two evolution choices. |

The existing Standard form retains its current identity and baseline combat behavior. Rank-ups must improve the model, equipment, and presentation—not only the numbers.

### Required visual progression before the branch

- **Standard:** current rune-bound skeletal guard: weathered ivory bone, dark steel, aged bronze, teal soul-runes, and indigo cloth.
- **Advanced:** visibly reinforced shoulder and forearm armor, improved shield and sword detailing, brighter but restrained runes.
- **Elite:** layered armor, stronger silhouette, decorated shield and blade, more visible soul-rune work.
- **Champion (before choice):** ornate high-fantasy armor, distinctive crest, stronger soul-core glow, and a clearly superior silhouette while preserving the recognizable Skeleton Warrior identity.

These must be actual resource-pack presentation upgrades. A rank change must not be represented solely by scaling the same model or changing a hidden stat.

## 5. Champion evolution choices

At Champion, the Grimoire offers exactly two Skeleton Warrior branches. The selected branch changes its Champion appearance and specialization immediately. The branch's Legendary form is then earned automatically at 1,000 total Battle Merit.

### Choice A — Oathbound Bulwark → Legendary: Sepulchral Warden

**Role:** dedicated guardian, formation anchor, and summoner protector.

| Form | Proposed health | Proposed melee damage | Proposed speed |
|---|---:|---:|---:|
| Oathbound Bulwark (Champion) | 72 | 9 | 0.24 |
| Sepulchral Warden (Legendary) | 96 | 12 | 0.23 |

**Champion form — Oathbound Bulwark**
- Visual identity: heavier blackened-steel and bronze armor, broad tower shield, reinforced sword, defensive crest, and concentrated teal ward-runes.
- Signature ability — **Aegis Intercept:** when the summoner is threatened within its protection radius, it prioritizes the attacker and briefly mitigates damage reaching the summoner.
- Combat behavior: holds ground more reliably, prefers threats attacking the summoner, and trades movement and attack speed for protection and staying power.

**Legendary form — Sepulchral Warden**
- Visual identity: monumental high-fantasy guardian silhouette, ornate tower shield, spectral ward motifs, luminous chest sigil, and a unique defensive animation set.
- Signature ability — **Eternal Bastion:** periodically creates a short-lived protective ward around the summoner and nearby allied undead.
- Proposed stat direction: highest durability and protection, lower movement speed, and lower damage than the offensive branch.
- Final identity: the army's premier bodyguard and defensive anchor.

### Choice B — Grave Reaver → Legendary: Soulrender Knight

**Role:** aggressive frontline executioner and hostile-monster breaker.

| Form | Proposed health | Proposed melee damage | Proposed speed |
|---|---:|---:|---:|
| Grave Reaver (Champion) | 50 | 14 | 0.30 |
| Soulrender Knight (Legendary) | 64 | 18 | 0.32 |

**Champion form — Grave Reaver**
- Visual identity: shield removed, two-handed soul-forged greatblade, more aggressive armor profile, forward-leaning posture, and brighter concentrated soul-fire.
- Signature ability — **Sundering Lunge:** commits to a forceful gap-closing attack against a valid hostile target, subject to a cooldown.
- Combat behavior: pursues threats more aggressively, prioritizes damage and target pressure, and gives up some defense to hit harder and move faster.

**Legendary form — Soulrender Knight**
- Visual identity: imposing dark-knightly silhouette, oversized rune-carved greatblade, spectral soul-flame accents, distinct attack animation, and a unique Legendary model/texture.
- Signature ability — **Reaping Arc:** performs a heavy sweeping strike against multiple nearby valid hostile monsters, subject to a cooldown.
- Proposed stat direction: highest melee damage and better pursuit speed, lower durability than the defensive branch.
- Final identity: the army's elite offensive breaker.

The names above are proposed design names and can be renamed before implementation. The roles and mechanical distinction are the important requirements: one branch must be recognizably defensive; the other must be recognizably offensive. They must not be two cosmetic variants with nearly identical behavior.

## 6. Grimoire evolution experience

The Grimoire of the Grave remains the sole interface for evolution and army management.

When one or more owned undead reach Champion:

1. The Legion section displays a distinct **Evolution Available** entry and a count of pending choices.
2. The player opens the entry and selects the specific Champion undead. Multiple Skeleton Warriors must remain distinguishable as individual units.
3. A comparison screen presents the two species-specific options together. Each option must have its own actual portrait image, name, role, short description, and key stat direction.
4. Selecting an option opens its detailed profile: Champion-form artwork, Legendary-form preview, health/damage/speed comparison, signature abilities, passive effects, and behavior description.
5. A final confirmation makes the one-time branch choice explicit before it is committed.
6. On confirmation, the undead changes immediately to the selected branch's Champion form. Its rank remains Champion until it independently reaches the Legendary threshold.

No evolution choice expires. An undead awaiting a decision remains Champion and keeps its accumulated merit. The initial design has no respec or branch swapping; any future reset would require a separate, explicit ritual design.

Portraits and previews must use dedicated Arcanum art, not unrelated vanilla placeholders. The exact presentation technique must be validated against the stable Bedrock UI capabilities before implementation; the required user experience must not be silently reduced to text-only buttons.

## 7. Implementation and validation gates

This is a design specification only. Do not implement rank progression as part of the existing Skeleton Warrior combat-completion work without a separate scoped implementation change.

The future implementation must include:

- Server-authoritative merit awards and rank changes.
- Per-undead versioned persistence and duplicate-award protection.
- Automatic, exactly-once rank notifications, including offline delivery.
- Champion pending-choice discovery through the Grimoire.
- Owner and registry validation before showing or applying an evolution.
- Atomic, one-time evolution selection and branch-specific Champion/Legendary variants.
- Dedicated geometry, textures, animations, and controller coverage for every rank/branch form.
- Regression tests for merit eligibility, caps, rank thresholds, offline notices, duplicate events, corrupt persistence, multiple identical undead, ownership checks, and irreversible branch selection.
- Creator Tools, security audit, packaging, and CI validation before the final Android/Minecraft runtime test.

Android/Minecraft testing remains the final validation stage, after the automated and static gates pass.

## 8. Decisions still open for design review

The staged code, UI, asset, validation, and release sequence is defined in the [implementation roadmap](UNDEAD_PROGRESSION_IMPLEMENTATION_PLAN.md).

1. Confirm the two branch names: Oathbound Bulwark / Sepulchral Warden and Grave Reaver / Soulrender Knight.
2. Tune Battle Merit thresholds and awards through a pacing target for normal survival play.
3. Confirm the exact ability trigger timing, radius, effects, and cooldowns during technical design.
4. Validate how the two illustrated evolution profiles can be presented in the stable Grimoire UI without losing the requested artwork and comparison detail.
