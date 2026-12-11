# Undead Legion Resonance and Recovery

## Design goals

Undead rank advancement must reward contribution without making survival a grind wall. Every supported undead therefore has a recovery baseline, and units benefit from fighting alongside their summoner's registered legion. These bonuses improve survivability and combat performance; they do not directly award or multiply Battle Merit.

## Skeleton Warrior baseline

- Outside combat, recover 1 health point every 10 seconds.
- Recovery pauses for 5 seconds after the unit takes or deals damage.
- Recovery never exceeds the entity's effective maximum health.
- Missing health components or failed health writes are safely ignored and logged only through the owning system's normal error handling.

## Legion Resonance

Only other registered undead belonging to the same summoner count as allies. The resonance radius is 8 blocks; enemy undead, wild undead, unregistered entities, and another player's army do not count.

| Nearby allied undead | Passive recovery per 10 seconds | Combat resonance |
|---:|---:|---|
| 0 | 1 health | None |
| 1 | 2 health | Resistance I |
| 2 or more | 3 health | Resistance I and Strength I |

Resonance effects are refreshed while allies remain nearby. The recovery bonus is capped at two counted allies, preventing larger groups from scaling without limit. The current per-player army cap is three.

## Formation synergy roadmap

The first implementation uses same-owner legion proximity because Skeleton Warrior is currently the only recruit. Once multiple undead roles exist, formation synergy should recognize distinct roles rather than simply counting bodies. Proposed future combinations include a frontline defender with a ranged unit, or a frontline defender with a support/caster unit. Distinct-role formations can unlock role-specific tactical bonuses and Grimoire formation profiles. No formation bonus is granted until those roles and their combat behavior actually exist.

## Merit integrity

- Passive healing, Resistance, Strength, and formation bonuses do not award Battle Merit.
- Only the existing verified combat contribution rules award Merit.
- Healing is never allowed to exceed maximum health.
- Combat recovery delay prevents regeneration from trivializing active encounters.
- Allied counts are owner-verified and registry-verified; proximity alone is not sufficient.

## Validation boundary

Unit tests cover resonance scaling and timing constants. Static tests cannot verify actual effect strength, health component behavior, or Bedrock event ordering in a live world. Runtime testing remains required before final balance approval.


## Evolution branch abilities

| Form | Ability | Effect |
|---|---|---|
| Oathbound Bulwark | Aegis Ward | Resistance I for its summoner and same-owner registered undead within 6 blocks |
| Sepulchral Warden | Sepulchral Ward | Resistance II for its summoner and same-owner registered undead within 8 blocks |
| Grave Reaver | Executioner's Rush | Strength I and Speed I for 4 seconds after dealing or receiving damage |
| Soulrender Knight | Soulrender Surge | Strength II and Speed II for 5 seconds after dealing or receiving damage |

The defensive aura is refreshed while its summoner or registered allies remain within range. Offensive surges refresh only during the post-hit combat window. These abilities do not award or multiply Battle Merit.


## Soulrender cleave

The Legendary Soulrender Knight's sweeping strike is a bounded area attack: it can hit up to two additional hostile monsters within 3.5 blocks for 40% of its melee attack damage, with a 30-tick cooldown. Players and entities in the \`arcanum_undead\` family are excluded. The sweep has a recursion guard and does not trigger an unbounded chain of additional sweeps.
