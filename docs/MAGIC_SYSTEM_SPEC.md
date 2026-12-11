# Magic system — current implementation and design boundaries

## Implemented spell loop

Soul Focus (arcanum:soul_focus) is the first non-consumed casting item. It currently casts Soul Drain.

| Rule | Current prototype |
|---|---:|
| Starting Necrotic Energy | 50 |
| Maximum Necrotic Energy | 100 |
| Passive regeneration | 2 every 40 ticks (2 seconds) |
| Soul Drain cost | 15 Necrotic Energy |
| Soul Drain range | 12 blocks |
| Soul Drain damage | 6 health points |
| Soul Drain healing | Up to 3 health points |
| Successful-cast cooldown | 120 ticks (6 seconds) |

The values are initial playtest values, not final balance commitments.

## Soul Focus

- Identifier: arcanum:soul_focus.
- Non-consumed casting item with an item cooldown and matching server-side cooldown.
- Recipe: one amethyst shard, one bone, and one stick in a vertical column.
- Its icon still temporarily uses a vanilla stick texture; dedicated high-fantasy art is outstanding.

## Soul Drain server contract

1. Validate caster, profile, cooldown, and full energy cost.
2. Raycast up to 12 blocks and select the nearest valid living entity.
3. Exclude players from targeting; PvP spell targeting is not designed.
4. Deduct through the shared resource ledger only after target validation.
5. Apply 6 magic damage. Refund through the same ledger if damage is rejected.
6. On a successful hit, heal the caster by up to 3, capped at effective maximum health.
7. Start the server cooldown only after a successful hit.
8. Treat an exception during damage resolution as ambiguous; do not automatically refund because damage may already have applied.

## Regeneration and persistence

- Server-side regeneration: 2 Necrotic Energy every 40 ticks for active players only.
- No offline regeneration.
- Necrotic Energy is capped at 100 by the shared ledger.
- Corrupt player profiles fail closed and are never silently replaced.
- Future spells must use the same profile, ledger, validation, cooldown, and server-authoritative execution patterns.

## Soul Essence — implemented acquisition source

Soul Essence is separate from Necrotic Energy. It is a long-term progression/ritual candidate resource; no costs or sinks are active.

- Eligible target: a hostile entity matching the monster family and not arcanum_undead, marked only when the stable spawn event reports natural cause Spawned.
- Player must deal at least 3 direct damage and be the top direct player damage contributor when the eligible hostile dies.
- Reward: 1 Soul Essence.
- Daily limit: 10 per player per Minecraft world day.
- Exclusions: passive mobs, player entities/PvP, Arcanum undead, event-created/player-triggered spawns, bred entities, and entities that existed before the reward system observed their natural spawn.
- Projectile attribution is not enabled until its damage-source attribution is separately validated.
- The top contributor must be online when the target dies.
- Per-target eligibility/claim and per-player daily count are persisted separately from the player-profile balance. Daily quota and target claim are committed before credit; failure may lose a reward but cannot replay it for duplicate credit. Corrupt state fails closed.

The rate and target mix require retail Bedrock playtesting. Do not introduce progression costs until measured acquisition rates and a complete reward/sink budget are reviewed.

## Six magical disciplines — taxonomy, not yet mechanics

| Discipline | Intended domain | Current state |
|---|---|---|
| Soulcraft | Soul refinement, binding, imprints, relic crafting | Design only |
| Necromancy | Raising, sustaining, and shaping undead | Grimoire Raise Dead currently summons the unlocked Skeleton Warrior; broader school mastery is not implemented |
| Death Magic | Direct damage, execution, decay, life-drain spells | Soul Drain is the only implemented spell and is not yet gated by school mastery |
| Blood Magic | Health-for-power exchanges, sacrifice, risk/reward rites | Design only; no health-cost mechanics implemented |
| Curses | Debuffs, marks, weakening, area denial | Design only |
| Dominion | Command, formations, army-wide enhancements | Current Follow/Guard/Assault orders are army commands, not a Dominion mastery system |

## Remaining systems

- School mastery, spell unlock requirements, spell slots/loadouts, and additional spells.
- Spell-specific targeting and multiplayer consent rules.
- Ritual tiers, interruption/cancellation, catalysts, and transactional guarantees.
- Resource HUD and richer spellbook navigation.
- Dedicated Soul Focus art and spell VFX/audio.
- Balance testing for energy regeneration, spell costs, and Soul Essence acquisition.

No preview APIs, parallel resource stores, client-authoritative damage, or unvalidated costs are permitted.
