# Player profile, rank progression and resource system — v4

## Scope and implementation status

This specification separates persistent player identity from player-rank balance. The profile stores the original resource/rank fields plus a bounded lifetime-stat record, achievement unlocks, and a recent event Chronicle. Player-rank requirements and school mastery are separate progression dimensions. A free, confirmed rank-promotion prototype is active; rank rewards and costs remain disabled.

Implemented: v4 profile persistence; explicit v1-to-v4, v2-to-v4, and v3-to-v4 migration; centralized Soul Essence and Necrotic Energy mutations; active-player Necrotic Energy regeneration; Soul Focus and Soul Drain; bounded Soul Essence combat rewards; persistent player event statistics; eight achievement definitions; a 32-event Chronicle; six bounded school-mastery tracks; five castable spell actions across four additional focuses plus Soul Drain; and Grimoire Dossier/Chronicle/Spellbook/Mastery navigation.

Not implemented: player-rank experience points, promotion costs/rewards, spell selection/loadouts, mastery-gated spell unlocks, mastery combat bonuses, additional spells beyond the current six school actions, death/recovery gameplay, ritual services, workstations, and structures.

## Persistent profile

- Storage: one namespaced dynamic property on the player entity, `arcanum:player_profile`.
- Current schema: `4`. Valid v1, v2, and v3 profiles migrate to v4. Migrations preserve all existing supported fields and initialize the bounded Soul Essence reward-receipt ledger.
- Fields: `schemaVersion`, `soulEssence`, `necroticEnergy`, `rank`, `stats`, `achievements`, `chronicle`, `schoolMastery`, and `soulEssenceReceipts`.
- Initial values remain Soul Essence `0`, Necrotic Energy `50`, rank `initiate`, zero lifetime statistics, and empty achievement/Chronicle arrays.
- `stats` contains four non-negative safe-integer counters: total Soul Essence earned, successful Soul Drain casts, Skeleton Warriors raised, and Champion paths chosen.
- Achievement IDs are allow-listed, unique, and bounded to eight definitions. Chronicle entries are allow-listed event IDs and retain only the latest 32 events.
- The serialized profile remains limited to 2 KiB. All collections, counters, school IDs, mastery values, and up to 16 unique reward receipts (each at most 64 characters) are validated on every read/write. Each of the six allow-listed school tracks is a safe integer from 0 to 1,000.
- The profile belongs to the player entity, not a display name.

## Migration and failure policy

- Missing data creates the v4 default once.
- Valid v1 and v2 records migrate directly to v4 while preserving their supported balances, rank, counters, achievements, and Chronicle; school mastery and reward receipts are initialized where absent. A valid v3 record preserves all v3 fields and initializes only the reward-receipt ledger.
- Malformed v1 data, malformed JSON, wrong field types, extra fields, invalid values, oversized data, invalid event/achievement IDs, and unknown schema versions fail closed.
- Invalid stored data is never silently replaced with a fresh profile.
- Mutations use a validated draft; the record is written only after all invariants pass.
- Chronicle growth is capped at 32 records; oldest entries are discarded first. Achievement unlocks are permanent and unique.

## Resource ledger

- Canonical resources remain Soul Essence (`soulEssence`) and Necrotic Energy (`necroticEnergy`).
- General credits and spends use the shared `adjustResource` operation. Soul Essence death rewards use a combined profile transaction that increments both the spendable balance and lifetime-earned statistic together.
- Amounts must be positive safe integers. Spending cannot produce a negative balance.
- Soul Essence has no configured cap; credits cannot overflow JavaScript's safe-integer range.
- Necrotic Energy has a provisional cap of `100`; active players regenerate `2` every `40` game ticks.
- Soul Drain costs `15` Necrotic Energy, targets a valid living non-player entity in line of sight up to 12 blocks, deals 6 damage, restores up to 3 health, and has a 120-tick successful-cast cooldown. Values remain playtest tuning.

The first Soul Essence source remains: natural hostile monster deaths, top direct player contributor, minimum 3 player damage, one Soul Essence per eligible death, and a 10-per-player-per-world-day cap. Only direct damage is currently attributed; projectile attribution remains disabled. The player must be online at death. The daily quota and entity claim are committed before a bounded pending-credit record is written. Profile credit stores the balance, lifetime statistic, Chronicle event, achievement unlocks, and entity reward receipt in one validated profile transaction. If that profile write fails, the pending reward is retried on player join. The receipt makes retries idempotent if pending-record cleanup fails. Pending records and receipts are bounded; new rewards pause while an earlier pending reward cannot be recovered. This source still requires live balance testing, so no costs or sinks are active.

Command Capacity remains an army-registry cap, not a spendable player resource: 3 owned units per player and 128 registered units per world.

## Soul Essence reward recovery

- Each eligible hostile death uses the engine entity ID as an idempotency key.
- A bounded player dynamic property stores up to 16 pending reward IDs after the daily quota and target claim are committed.
- The profile transaction adds one Soul Essence, increments lifetime earnings, appends the Chronicle event, unlocks any achievement, and records the reward receipt atomically.
- Pending credits are retried at player spawn. A committed receipt prevents a second credit if cleanup of the pending list failed.
- If pending data is malformed, oversized, or cannot be committed, the system fails closed. It does not invent a replacement balance or silently clear the record.
- The 16-entry receipt window is protected by pausing new rewards whenever pending recovery is blocked, preventing a still-pending receipt from being evicted.

## Player Chronicle and achievements

Events are recorded only after the associated action succeeds:
- Eligible Soul Essence reward: increments lifetime recovered essence and adds a Chronicle event in the same profile transaction as the balance credit.
- Successful Soul Drain: increments the successful-cast counter after damage succeeds.
- Successful Skeleton Warrior summon: increments the raised-warrior counter after ownership, progression initialization, and registry registration succeed.
- Successful permanent Champion path choice: increments the evolution-path counter after the selection service succeeds.

Implemented achievements:
- First Echo — recover your first Soul Essence.
- Tenfold Tithe — recover 10 total Soul Essence.
- Keeper of Fifty — recover 50 total Soul Essence.
- First Siphon — successfully cast Soul Drain once.
- Adept of the Siphon — successfully cast Soul Drain 25 times.
- First Vanguard — raise a Skeleton Warrior.
- Triumvirate — raise three Skeleton Warriors over time.
- A Chosen Oath — choose a permanent Champion path.

The Chronicle stores the latest 32 event IDs and the Grimoire displays the latest 12 in reverse chronological order. Lifetime counters and unlocked achievements persist after older event rows roll off. These achievements do not grant player-rank XP or auto-promote players. Their underlying lifetime statistics may satisfy explicit rank milestones.

## Player rank and magic-school separation

Rank names remain Initiate → Gravecaller → Necromancer → Deathweaver → Lich Lord → Death Sovereign. The Grimoire now exposes a guarded, one-rank-at-a-time promotion flow. Promotion requirements are based on lifetime Soul Essence earned (not current balance), combined school mastery, the number of schools meeting a rank-specific mastery threshold, and selected lifetime actions. Promotions are free and never spend Soul Essence or Necrotic Energy. Players must explicitly review and confirm each promotion; rank never advances automatically. The current thresholds are a first progression prototype and are not yet live-balanced.

The six schools are Soulcraft, Necromancy, Death Magic, Blood Magic, Curses, and Dominion. Each has an independent 0–1,000 mastery track: Novice (0), Adept (100), Expert (300), Master (600), and Grandmaster (1,000). Successful school actions award 5 points. Mastery currently does not gate spells, grant combat bonuses, spend Soul Essence, or promote player rank.

## Player-rank requirements — prototype 0.1.9

| Current rank | Next rank | Lifetime Soul Essence earned | Combined mastery | Schools at minimum mastery | Additional milestone |
|---|---|---:|---:|---:|---|
| Initiate | Gravecaller | 3 | 100 | 1 at 100 | Raise 1 Skeleton Warrior |
| Gravecaller | Necromancer | 10 | 300 | 2 at 100 | Raise 3 Skeleton Warriors over time |
| Necromancer | Deathweaver | 25 | 600 | 2 at 200 | Cast Soul Drain successfully 25 times |
| Deathweaver | Lich Lord | 50 | 1,200 | 3 at 300 | Choose 1 permanent Champion path |
| Lich Lord | Death Sovereign | 100 | 2,000 | 4 at 400 | Choose 3 permanent Champion paths |

- Requirements use lifetime earned Soul Essence, not the spendable balance. Future costs must not erase qualification.
- Combined mastery is the sum of the six independent school tracks.
- Rank promotion is a separate explicit Grimoire action with a second confirmation screen.
- Each promotion advances exactly one rank. Maximum rank has no further promotion action.
- Promotion preserves every resource, stat, achievement, mastery track, army unit, and Chronicle entry.
- Requirements are checked again at commit time; stale UI state cannot bypass them.
- No promotion grants a resource or combat stat yet. These thresholds are provisional until the acquisition rate and full progression loop receive retail playtesting.

## Titles and player legacy

- Eight titles are available from persistent player milestones and current rank: Initiate of the Veil, Soulkeeper, Adept of the Siphon, Grave Commander, Oathkeeper, Deathweaver, Lich Lord, and Eternal Sovereign.
- Unlocks are derived from the existing profile's permanent achievement IDs and rank. There is no duplicate title-unlock ledger and no profile schema migration.
- The active title ID is stored separately in the player dynamic property `arcanum:active_title`.
- New players use Initiate of the Veil as the default title without writing a new property.
- The Grimoire's Titles & Legacy page lists unlocked and locked titles and allows selection only from unlocked entries.
- Invalid, unknown, or locked title values fail closed. A failed write never reports a successful selection.
- Titles are identity/presentation rewards only. They do not grant stats, resources, combat effects, rank progress, or army capacity.

## Multiplayer and authority

- Profile creation/migration and all mutations are server-side.
- Counters record successful server-validated actions, not UI clicks.
- Failed spell casts, failed summon attempts, declined menus, and failed evolution transactions do not record achievements.
- If Chronicle persistence fails after a completed cast, summon, or evolution, the already-completed gameplay action is not reversed. The relevant service reports the journal-write status where available.
- Corrupt profile data remains untouched and is reported to the player.

## Remaining work

- Finalize rank requirements and progression pacing from live playtesting.
- Balance Soul Essence source rates against future sinks before adding costs.
- Add mastery-gated spell unlocks only after the initial spell roster and balance are playtested.
- Add transactional ritual services and original Arcanum stations.
- Add structures, exploration records, relics, and broader collection systems. Titles are now implemented.
- Validate the exact packaged artifact in retail Bedrock on Android; automated gates do not constitute runtime acceptance.
