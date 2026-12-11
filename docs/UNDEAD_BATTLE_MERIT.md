# Undead Battle Merit

## Scope

Battle Merit is an individual progression score stored on each owned undead entity. It is separate from the player's Necromancer rank and resources. The first runtime implementation supports the Tier 1 Skeleton Warrior; the award service is intended to be reused by other undead after their combat roles and event attribution are integrated.

## Rank thresholds

| Rank | Cumulative Battle Merit |
|---|---:|
| Standard | 0 |
| Advanced | 100 |
| Elite | 300 |
| Champion | 650 |
| Legendary | 1,000 plus a selected Champion evolution |

Rank advancement is automatic. A unit at 1,000 Merit without an evolution path remains Champion. When its owner selects one of the two permanent Champion paths in the Grimoire, the selected branch's Legendary final form is applied immediately if the unit already has 1,000 Merit. Otherwise, the same branch is retained until the Legendary threshold is reached.

## Verified combat awards

- Damage: 1 Merit per 3 actual damage dealt, up to 6 damage Merit per hostile target and per undead.
- Kill participation: +2 Merit for the top damage contributor to a hostile target, once when that target dies.
- Summoner defense: +2 Merit when the summoner is hurt by a hostile that the same undead has already damaged. This is deduplicated per owner and hostile target.
- Maximum per undead per hostile target: 10 Merit.

Passive mobs, player-versus-player damage, unregistered undead, and undead-on-undead damage do not award Merit. Only direct entity damage is credited in this first implementation; projectile attribution and role-specific support actions require explicit attribution rules before being enabled.

## Persistence and notifications

The Merit total, rank, selected evolution path, and pending rank notifications are stored in the entity's versioned progression record. Combat contribution bookkeeping is transient and bounded; it only tracks active hostile encounters and is discarded when a target dies or old entries are evicted.

Rank-ups are applied as soon as their threshold is reached. The owner's chat receives a rank notification when online. If the owner is offline, the notification remains in the undead's progression record and is delivered when that owner next joins and the owned undead is loaded in a dimension scan. Malformed or unsupported progression records are not reset.

## Validation and limitations

Automated regression tests cover thresholds, caps, contribution attribution, excluded targets, duplicate kill/defense awards, persistence, and notification acknowledgement. Static checks cannot establish actual Bedrock event ordering or balance pacing. Runtime combat testing in Minecraft Bedrock remains required before treating the values as final.
