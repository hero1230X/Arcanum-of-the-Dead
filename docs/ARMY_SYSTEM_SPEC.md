# Grimoire-led legion, ownership, and Skeleton Warrior progression

## Current implementation boundary

The Grimoire-led army service currently supports one recruit: Arcanum's original Tier 1 Skeleton Warrior (`arcanum:skeleton_warrior`). Individual Battle Merit, Champion branch selection, Legendary forms, rank notifications, passive recovery, evolution abilities, group orders, recall-by-Follow, and confirmed dismissal are implemented for this unit.

Do not treat these Skeleton Warrior-specific mechanics as a completed universal undead framework. New units must be integrated through the shared ownership, registry, progression, and command services and require their own reviewed behavior and assets.

## Grimoire interface

- The player receives one non-craftable `hero1230x_arcanum_of_the_dead:grimoire` starter artifact when inventory space is available.
- The Grimoire opens **Raise and Evolve Legion** and **Rituals, Schools & Spells**.
- The Legion section supports Raise Dead, inspection/evolution, individual dismissal with irreversible-loss confirmation, targeted Follow/Guard/Assault orders, group Guard/Assault orders, Recall All (sets every loaded registered owned unit to Follow), and a Legion Memorial for restoring fallen Skeleton Warriors.
- Orders require the player to look at an owned Skeleton Warrior within 10 blocks.
- The second section is a functional six-school spellbook and separate mastery view. It describes the current Soul Drain, Soul Mend, Sanguine Bolt, Withering Hex, Raise Dead, and Legion Rally actions and their provisional costs/effects. Spell loadouts and ritual crafting remain unimplemented.
- No per-undead crafting tokens or separate command items are used. Soul Focus remains the separate Soul Drain casting item.

## Ownership contract

- Every summonable Arcanum unit has a unique engine entity ID.
- The server binds the entity to its summoning player through the stable `minecraft:tameable` component API.
- The entity stores the owner's player ID in `arcanum:owner_id` and carries the `arcanum:summoned_undead` tag.
- A unit is considered owned only if the custom owner ID, engine tame-owner ID, and Arcanum summoned tag agree.
- Display names are never used as owner identities. Client-supplied entity IDs and player names are not proof of ownership.

## Persistent world registry and capacity

- Dynamic property: `arcanum:army_registry`, schema version `1`.
- Records contain `entityId` and `ownerId`.
- Limits: 128 registered unit records per world and 3 owned units per player.
- The registry is bounded to 32 KiB and validates records and duplicate entity IDs before use.
- Malformed, oversized, duplicate, or unsupported registry data fails closed; it is never silently reset to an empty roster.
- A dead registered Skeleton Warrior is copied into the bounded Legion Memorial before its registry slot is freed. The death record preserves the individual Battle Merit, rank, permanent evolution path, pending notices, name, last known dimension, and location.
- If owner binding or registry persistence fails during summoning, the new entity is removed.

These limits are currently hard capacity rules, not a spendable Command Capacity resource in the player profile.

## Summoning and resource policy

- Raise Dead summons the currently unlocked Skeleton Warrior through the Grimoire's server-side army service.
- No Soul Essence is charged for Raise Dead. A bounded earning source now exists: 1 Soul Essence for the top direct player damage contributor to an eligible naturally spawned hostile kill (minimum 3 player damage), capped at 10 rewards per player per Minecraft world day.
- This source is not yet economy-balanced in retail Bedrock. Do not add summon costs, recruit fees, or other sinks until acquisition rates are measured and purchase transactions are tested.

## Legion Memorial and resurrection

- Dynamic property: `arcanum:army_memorial`, schema version `1`, bounded to 64 records and 32 KiB. The oldest record is discarded when the limit is exceeded. Records are filtered by the verified owner ID.
- Only a registered Skeleton Warrior with a valid owner ID and validated progression record can create a memorial entry. Duplicate death callbacks cannot create duplicate records. Corrupt or unsupported memorial data fails closed.
- The Grimoire displays each owner's fallen warriors and requires explicit confirmation before restoration.
- Restoration costs 25 Necrotic Energy through the shared player resource ledger and does not spend Soul Essence. The warrior is recreated near the player, not teleported to its death site.
- The restored entity receives the original base tier, Battle Merit, rank, permanent Champion path, pending rank notices, and name. The correct visual rank/evolution events are applied before registry registration.
- Restoration enforces the existing 3-unit/player and 128-unit/world limits. The memorial record is consumed only after the new entity is registered.
- If memorial cleanup fails after registration, the saved new-entity ID lets the next Grimoire attempt reconcile the existing unit instead of spawning or charging a second time. If a previous restoration cannot be reconciled because its entity is not loaded, the service fails closed and does not create a duplicate.
- The death location is retained for the record and display only; it is not used as a spawn destination.

## Orders

An order is accepted only when the target is a Skeleton Warrior in the player's view within 10 blocks, the engine tame-owner ID and custom owner ID match the player, the unit is present in the validated registry under that owner, and the requested order is exactly Follow, Guard, or Assault.

- **Follow:** follows the summoner and defends them against hostile monsters.
- **Guard:** stays near its original summoning point and returns toward that home area when outside its radius; it still defends the summoner.
- **Assault:** follows the summoner and proactively attacks nearby hostile monsters.

Unprovoked players are not generic targets. Hostile-player targeting is restricted to retaliation or summoner-initiated combat rules, with the owner explicitly excluded. Proactive Guard and Assault scans remain restricted to hostile monsters.

## Skeleton Warrior base form

| Attribute | Standard baseline |
|---|---:|
| Health | 32 |
| Melee damage | 6 |
| Movement speed | 0.25 |
| Follow range | 28 blocks |
| Base attack cycle | 1.2 seconds |
| Player army limit | 3 |

## Individual Battle Merit progression

Each owned registered Skeleton Warrior has its own versioned progression record. This progression is separate from the player's rank and resources.

| Rank | Cumulative Battle Merit |
|---|---:|
| Standard | 0 |
| Advanced | 100 |
| Elite | 300 |
| Champion | 650 |
| Legendary | 1,000 plus a selected Champion branch |

Rank advancement is automatic at thresholds. A unit at 1,000 Merit with no selected branch remains Champion until the player makes the permanent Champion choice. If the branch is selected after the unit has already reached 1,000 Merit, the matching Legendary form is applied immediately.

Merit awards are deliberately bounded:
- 1 Merit per 3 actual damage, capped at 6 damage Merit per hostile target per undead.
- +2 kill-participation Merit to the top damage contributor when the hostile target dies.
- +2 summoner-defense Merit when the summoner is hurt by a hostile target that the same owned undead has already damaged; this is deduplicated.
- Maximum total: 10 Merit per undead per hostile target.

Passive mobs, PvP damage, unregistered undead, and undead-on-undead damage do not award Merit. Passive recovery, Resistance, Strength, and evolution abilities do not award or multiply Merit. Contribution tracking is transient, bounded, and cleaned up.

Rank notifications are persisted per undead. Online owners receive notifications immediately; pending notices are delivered and acknowledged when the owner next joins and the owned unit is found. Legacy owned Skeleton Warriors receive an initial progression record; malformed or unsupported records are not overwritten.

## Permanent Champion evolution

At Champion, the owner chooses exactly one of two branches in the Grimoire. Selection has an explicit confirmation and permanently locks the path. The Legendary form is the final rank of that same branch; there is no second Legendary choice.

| Champion path | Champion role | Legendary destination |
|---|---|---|
| Oathbound Bulwark | Defensive guardian | Sepulchral Warden |
| Grave Reaver | Offensive executioner | Soulrender Knight |

### Oathbound Bulwark → Sepulchral Warden

| Form | Health | Attack | Speed | Follow range |
|---|---:|---:|---:|---:|
| Oathbound Bulwark | 48 | 7 | 0.22 | 28 |
| Sepulchral Warden | 64 | 8 | 0.22 | 32 |

- **Aegis Ward:** Resistance I to its summoner and same-owner registered allies within 6 blocks.
- **Sepulchral Ward:** Resistance II to its summoner and same-owner registered allies within 8 blocks.

### Grave Reaver → Soulrender Knight

| Form | Health | Attack | Speed | Follow range |
|---|---:|---:|---:|---:|
| Grave Reaver | 40 | 9 | 0.30 | 32 |
| Soulrender Knight | 48 | 12 | 0.32 | 40 |

- **Executioner's Rush:** Strength I and Speed I for 4 seconds after the unit deals or receives damage.
- **Soulrender Surge:** Strength II and Speed II for 5 seconds after the unit deals or receives damage.
- **Soulrender sweep:** up to 2 additional hostile monsters within 3.5 blocks take 40% of the Legendary attack value; 30-tick cooldown. Players and entities in the `arcanum_undead` family are excluded. A recursion guard prevents chain sweeps.

## Visual form mapping

Seven render states are supported: Standard, Advanced, Elite, Champion Oathbound Bulwark, Champion Grave Reaver, Legendary Sepulchral Warden, and Legendary Soulrender Knight. Each of the four branch forms has its own geometry identifier and dedicated texture atlas.

There is no generic Champion model. After reaching Champion but before choosing a branch, the warrior retains its Elite appearance and base Elite combat values. A Legendary form remains on the already selected Champion branch.

## Legion Resonance and recovery

- Recovery is processed every 200 ticks (10 seconds).
- A unit must be out of combat for 100 ticks (5 seconds) before recovery begins.
- Baseline recovery: 1 health per interval.
- One same-owner registered ally within 8 blocks: 2 health per interval and Resistance I.
- Two or more same-owner registered allies within 8 blocks: 3 health per interval, Resistance I, and Strength I.
- At most two allies count toward the bonus. Effects refresh while the conditions hold.
- Only registered allies with the same verified owner count; proximity alone is insufficient.
- Recovery is capped at effective maximum health and grants no Merit.

## Persistence and failure handling

- The unit is marked persistent to avoid normal distance-based despawning.
- Owner engine association, custom owner property, and registry membership are checked together.
- Progression records are versioned and validated; malformed data is not reset.
- A failed command transition does not silently change the stored command. If persistence fails, the previous event is restored where possible.
- Group orders scan all three dimensions but only command loaded, registered Skeleton Warriors with verified same-owner binding. Unloaded units are not modified; partial failures are counted and reported.
- Recall All is a group Follow order. It does not forcibly teleport units between dimensions.
- Individual dismissal requires owner and registry verification plus an explicit irreversible confirmation. The registry slot is removed first; if entity removal fails, registration is restored where possible. Dismissal permanently deletes the unit's Merit, evolution path, and equipment state (if any).
- If the registry is unavailable, summon and command actions are rejected rather than bypassing capacity.

## Not implemented / not yet runtime accepted

- Equipment upgrades, formations, and additional unlocked recruits remain unimplemented. Resurrection is implemented as a prototype and still needs live Bedrock testing.
- No Soul Essence summon cost. The first bounded natural-hostile-kill earning source is implemented; its live acquisition rate is not yet balanced.
- Offline owner cleanup beyond unit death is not implemented.
- AI pathing, Guard home behavior, animation playback, visual fidelity, combat balance, aura effects, and live Bedrock event ordering still require in-game testing on the target retail version. Automated checks and Creator Tools validation do not replace that acceptance test.