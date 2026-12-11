# Magic system — six schools, spellcasting, and mastery

## Core casting rules

Soul Focus is the first non-consumed focus. Four additional craftable foci now provide the other spell-school actions. Each focus is bound to one server-registered item custom component. Spell execution, target checks, costs, cooldowns, effects, and mastery writes are server-authoritative.

| Shared rule | Current prototype |
|---|---:|
| Starting Necrotic Energy | 50 |
| Maximum Necrotic Energy | 100 |
| Passive regeneration | 2 every 40 ticks (2 seconds) while online |
| Offline regeneration | None |
| Resource ledger | Shared player profile and `adjustResource` |

Spell costs use Necrotic Energy only. No spell spends Soul Essence. Values are first-pass balancing values and require testing in retail Bedrock 1.26.70 on Android.

## Spellbook

| School | Focus/action | Effect | Cost | Cooldown |
|---|---|---|---:|---:|
| Soulcraft | Soul Mend Focus | Restore up to 4 health, capped by effective maximum health | 18 NE | 300 ticks / 15 sec |
| Necromancy | Grimoire: Raise Dead | Summon and register one Skeleton Warrior, subject to 3/player and 128/world caps | No current cost | — |
| Death Magic | Soul Focus: Soul Drain | Nearest valid living target in 12 blocks; 6 magic damage and up to 3 self-healing | 15 NE | 120 ticks / 6 sec |
| Blood Magic | Sanguine Bolt Focus | Sacrifice 3 health, never below 4 remaining; deal 8 magic damage to a hostile monster within 12 blocks | 10 NE + 3 HP | 240 ticks / 12 sec |
| Curses | Withering Hex Focus | Apply Weakness I and Slowness I to a hostile monster for 120 ticks / 6 sec | 18 NE | 320 ticks / 16 sec |
| Dominion | Legion Rally Focus | Strength I and Speed I for 160 ticks / 8 sec to living registered Skeleton Warriors owned by the caster within 12 blocks | 25 NE | 600 ticks / 30 sec |

All player-targeting is excluded. Soul Mend is self-targeted. Sanguine Bolt and Withering Hex require a valid hostile monster-family target and exclude Arcanum undead. Soul Drain preserves its prior nearest-valid-living-non-player target contract; it awards Death Magic mastery only when its target is a hostile monster and not Arcanum undead. Legion Rally checks both persistent owner binding and the world army registry; foreign or unregistered units are never buffed.

## School mastery

School mastery is independent from undead Battle Merit, Soul Essence, and Necrotic Energy. Its six tracks contribute to player-rank eligibility, but never cause automatic promotion. It is stored in the same validated player profile; there is no second progression database.

- Each of the six tracks starts at 0 and caps at 1,000.
- Successful school actions award 5 points: Soul Mend → Soulcraft; Raise Dead → Necromancy; eligible Soul Drain → Death Magic; Sanguine Bolt → Blood Magic; Withering Hex → Curses; successful Legion Rally → Dominion.
- Failed, rejected, invalid, or cancelled actions award no mastery.
- Mastery is not currently a spell-unlock gate and does not modify damage, health, cooldown, or cost. It contributes to explicit player-rank requirements.
- Tier thresholds: Novice 0; Adept 100; Expert 300; Master 600; Grandmaster 1,000.
- Threshold-crossing notifications are sent only after the profile write succeeds. Points are capped and tier state is derived from the numeric score.

## Grimoire spell loadout

- Each player has three persistent spell slots stored in a separate, bounded dynamic property: `arcanum:spell_loadout`.
- Schema v1 stores exactly three unique spell IDs or null values. The property is independent of player-profile schema v4 and does not require a profile migration.
- New players receive a default in-memory loadout with Soul Drain in slot 1 and two empty slots. This default is persisted when the player changes a slot.
- Supported focus spells: Soul Drain, Soul Mend, Sanguine Bolt, Withering Hex, and Legion Rally. Raise Dead remains a Grimoire Necromancy action, not a focus-item spell.
- A spell may occupy only one slot. Players may replace or clear a slot through the Spellbook.
- Every focus-item cast checks the server-side loadout before invoking the spell service. An unassigned focus cannot spend resources, trigger effects, award mastery, or start a spell-service cooldown.
- Invalid, corrupt, oversized, or unreadable loadouts fail closed and are never silently replaced. Failed writes do not claim the slot was changed.
- The loadout is a preparation limit, not a second spell progression or resource system. No Soul Essence cost is charged for changing slots.

## Ritual Chamber — first station prototype

The first ritual station uses a vanilla Enchanting Table as an Arcanum Ritual Table. The Grimoire only offers execution when the player is within four horizontal blocks and one vertical block of the table.

| Ritual | Ingredients | Result | Cooldown |
|---|---|---|---:|
| Soul Convergence | 1 Ghast Tear, 2 Amethyst Shards, 4 Bones | Restore 30 Necrotic Energy; rejected if the result would exceed 100 | 600 ticks / 30 sec |
| Crypt Ward | 2 Soul Sand, 1 Glowstone Dust, 1 Iron Ingot | Resistance I to the ritualist for 600 ticks / 30 sec | 1,200 ticks / 60 sec |

- Server-side validation checks station range, player/profile, cooldown, inventory contents, and energy headroom before consuming ingredients.
- Ingredients are planned by inventory slot and exact item identity. In-session inventory write failures attempt restoration from cloned stack snapshots.
- Soul Convergence credits Necrotic Energy through the shared resource ledger. A failed profile write attempts to restore the ingredients.
- Crypt Ward restores ingredients after an explicit effect rejection. If effect application throws ambiguously, ingredients remain spent to avoid granting a possible free ritual.
- No Soul Essence is spent or generated. These first rituals are material-funded prototypes.
- Ritual cooldowns persist per player in a separate schema-v1 dynamic property and use the world absolute tick. A cooldown is reserved before ingredients are consumed; known in-session failures restore the prior cooldown state when inventory rollback succeeds. Crash-recovery journals for interruption between inventory and resource/effect commits remain outstanding.
- The Enchanting Table is a temporary vanilla station integration, not a new Arcanum block. Original high-fantasy station geometry, textures, block identifiers, and dedicated station progression remain future work.

## Profile persistence and migration

Player profile schema is v4. Valid v1, v2, and v3 profiles migrate to v4 preserving supported balances, rank, statistics, achievements, Chronicle, and school mastery while initializing only fields introduced by later schemas. Malformed and unsupported profiles fail closed and are not replaced.

School mastery values must be safe integers between 0 and 1,000, and the mastery object must contain exactly the six allow-listed schools. The profile retains its 2 KiB serialized-size limit. All profile writes pass shared shape/range validation.

## Cost and failure semantics

- Validate player, profile, cooldown, resource balance, health/target requirements, and eligible owner state before committing costs.
- Deduct only after the action is eligible to execute.
- When a health/effect/damage operation explicitly rejects execution, refund through the shared ledger where the operation is known not to have applied.
- When an API exception leaves the effect ambiguous, do not automatically refund if doing so could grant a free cast after an action was applied.
- Partial multi-effect success (for example one curse debuff applied but the second rejected) is treated as a completed partial cast; no double refund.
- Mastery persistence failure does not reverse an already-completed spell or summon. The service reports whether mastery was recorded.
- Cooldowns are bounded server-side per-player maps; stale entries expire and map growth is capped.

## Soul Essence economy boundary

Soul Essence remains a separate long-term progression/ritual resource. Its current source is one per eligible naturally spawned hostile monster death when the player is the top direct damage contributor and contributed at least 3 damage, capped at 10 per player per Minecraft world day. Player-created/event-created, bred, passive, PvP, and Arcanum undead targets are excluded. Projectile attribution remains disabled. The acquisition rate has not been live-balanced; no Soul Essence costs or sinks are active.

## Visual/audio state and remaining work

The four new foci currently use vanilla item texture placeholders in the Arcanum item atlas; dedicated original high-fantasy icons, spell particles, animations, sounds, and a richer HUD remain outstanding. The Grimoire has spellbook and school mastery pages. Three persistent Grimoire spell slots are implemented. Soul Drain is equipped by default; the other focus spells must be assigned through the Spellbook. Unassigned focus items cannot cast. Player-rank criteria and confirmed promotion are implemented as a provisional prototype. The first material-funded Ritual Chamber and two rituals are implemented using an Enchanting Table. Persistent ritual cooldowns, crash-recovery journals, custom Arcanum workstation blocks, mastery-gated spell unlocks, additional spells, world structures, exploration records, and relics remain future work.

No preview APIs, parallel resource stores, client-authoritative damage, unbounded cooldown maps, or unvalidated costs are permitted.
