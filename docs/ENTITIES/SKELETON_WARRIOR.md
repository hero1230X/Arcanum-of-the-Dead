# Skeleton Warrior — frontline undead design sheet

**Identifier:** `arcanum:skeleton_warrior`  
**Role:** frontline protector / first summonable undead  
**Tier:** common  
**Visual direction:** high fantasy, rune-bound skeletal guard

## Combat specification

| Attribute | Prototype value |
|---|---:|
| Health | 32 points (16 hearts) |
| Melee damage | 6 points (3 hearts) |
| Movement speed | 0.25 |
| Follow range | 28 blocks |
| Melee attack cooldown | 1.2 seconds |
| Per-player army limit | 3 |

These values are first-pass balancing values; they are not final.

## Visual specification

- Humanoid skeleton silhouette with a readable skull, rib/torso mass, two arms, and two legs.
- Weathered ivory bone with warm grey shadow pixels; avoid a plain vanilla-skeleton recolor.
- Dark steel cuirass with aged bronze trim.
- Teal soul-rune down the chest and in the eye sockets.
- One short dark-steel sword and one compact rune shield.
- Torn indigo waist cloth for a high-fantasy necromantic silhouette.
- Custom 64×64 texture atlas, dedicated geometry, idle and walk animations.
- No Gravebound mesh, geometry, texture, animation, identifier, or other assets are used.

## Behavior

- Follows its summoner by default.
- Protects its summoner from hostile monsters and assists against monsters the summoner attacks.
- Never intentionally targets players.
- Can be switched between three server-issued orders: **Follow**, **Guard**, and **Assault**.
- Follow keeps the unit with its owner. Guard restricts it around its current home position while retaining owner-defense behavior. Assault follows the owner and proactively targets nearby entities in the `monster` family.
- Uses a custom tame-owner association so Bedrock's owner-aware AI has a real player owner, not a display-name guess.

## Summoning and ownership

- The Grimoire's Raise Dead rite summons one unlocked Skeleton Warrior at a safe point in front of the user. No separate summoning item or crafting recipe is used.
- The unit is tamed to the summoning player through the stable `EntityTameableComponent.tame(player)` API.
- Ownership is checked using both the engine's tame-owner ID and the unit's own dynamic owner property.
- A bounded world-level roster records entity IDs and owner IDs. The roster is capped at 128 units globally and 3 per player.
- Unit death removes the entity from the registry, even if its owner is offline.
- Invalid/corrupt registry data fails closed; summoning and commands are rejected rather than replacing the data.

## Commands

- Open the Grimoire's Raise and Evolve Legion section and look at an owned Skeleton Warrior within 10 blocks.
- Select Follow, Guard, or Assault directly; orders are explicit rather than cycling through an item use.
- Only the verified owner can issue an order.
- The selected mode is stored as an entity dynamic property and applied through the entity's named event/component groups.

## Prototype limitations

- The introductory Grimoire rite currently has no Soul Essence cost because the project does not yet have a Soul Essence earning loop. The per-player limit prevents unlimited summons while that source is being designed.
- No recall/despawn command, evolution, equipment upgrades, resurrection, formation orders, or multi-unit target selection yet.
- A final in-game test is still required for component-group transitions, AI targeting, pathing, owner persistence, and animation playback.
