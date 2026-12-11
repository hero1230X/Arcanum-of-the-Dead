# Skeleton Warrior — frontline undead design sheet

**Identifier:** `arcanum:skeleton_warrior`  
**Role:** frontline protector / first summonable undead  
**Base tier:** Tier 1  
**Current rank:** Standard  
**Visual direction:** high-fantasy rune-bound skeletal guard

## Baseline combat values

| Attribute | Standard baseline |
|---|---:|
| Health | 32 points (16 hearts) |
| Melee damage | 6 points (3 hearts) |
| Movement speed | 0.25 |
| Follow range | 28 blocks |
| Melee attack cooldown | 1.2 seconds |
| Per-player army limit | 3 |

These are the authored baseline values. Final balance still requires real gameplay testing.

## Appearance and animation

- Original humanoid skeletal model with a readable skull, rib/torso mass, arms, legs, sword, and shield.
- Dedicated 64×64 texture atlas and Arcanum-specific geometry.
- Weathered ivory bone, dark steel, aged bronze, teal soul-runes, and indigo cloth are the art direction.
- Idle, walk, and melee attack animations are wired through the client animation controller.
- The attack state is driven by the entity's attacking query; the animation swings the sword arm and moves the torso.
- No Gravebound mesh, geometry, texture, animation, identifier, or other assets are used.

## Combat and hostile-player rules

- Uses server-authored melee damage and attack cooldown.
- Acquires hostile monsters when in Assault mode; Guard acquires hostile monsters within its home-defense radius.
- Defends its summoner when a monster or another player attacks the summoner.
- Assists its summoner against a player or monster the summoner attacks.
- Retaliates against players or monsters that directly damage the warrior.
- The summoning owner is excluded from player target filters. Nearby players are not automatically hostile targets.
- No generic player-hunting behavior is enabled: player hostility is established by an attack against the owner/warrior or by the owner's own attack.

## Orders

- **Follow:** follows the summoner, with teleport recovery, and protects them from hostile attackers.
- **Guard:** holds around its home point, attacks hostile monsters within its defense radius, and protects its summoner.
- **Assault:** follows the summoner and proactively targets nearby hostile monsters; player targets are engaged only through the hostile-player rules above.
- Orders are explicit Grimoire-issued Follow, Guard, or Assault commands. There is no legacy command cycling.

## Summoning, ownership, and persistence

- The Grimoire's Raise Dead rite summons one unlocked Skeleton Warrior in front of the user. No separate summoning item or crafting recipe is used.
- The unit is tamed to the summoning player through the stable `EntityTameableComponent.tame(player)` API.
- Ownership checks require both the engine tame-owner ID and the unit's custom owner property.
- A bounded world-level roster records entity IDs and owner IDs. The registry caps the army at 128 units globally and 3 per player.
- Unit death removes the entity from the registry, freeing its capacity slot.
- Invalid/corrupt registry data fails closed; summoning and commands are rejected rather than replacing the data.

## Commands

- Open the Grimoire's Raise and Evolve Legion section and look directly at an owned Skeleton Warrior within 10 blocks.
- Select Follow, Guard, or Assault directly.
- Only the verified owner can issue an order.
- The selected mode is stored as an entity dynamic property and applied through named entity events/component groups.

## Undead rank and evolution design

The Skeleton Warrior is **Tier 1, Standard rank** at its current baseline. Tier and rank are separate: Tier 1 defines this species' base identity, while its individual Standard → Advanced → Elite → Champion → Legendary rank is earned through its own performance.

- Standard, Advanced, Elite, Champion, and Legendary are universal ranks for all undead.
- Rank advancement is automatic and produces a chat notification for the owner.
- Reaching Champion unlocks two Skeleton Warrior-specific evolution choices in the Grimoire. Selecting one changes the Champion form; that branch's Legendary form is reached through further automatic advancement.
- The first proposed branches are the defensive **Oathbound Bulwark → Sepulchral Warden** and offensive **Grave Reaver → Soulrender Knight**.
- Rank, merit, and evolution choice belong to each individual undead, not to the player's Necromancer progression.
- Full proposed thresholds, merit awards, abilities, visual stages, branch profiles, and UI requirements are in [Undead Rank and Evolution Progression](../UNDEAD_PROGRESSION_SPEC.md).

**Implementation status:** progression and evolution are design-only. They are not present in the current gameplay build.

## Remaining validation

- Automated validation can verify JSON structure, references, filters, and regression behavior.
- Minecraft runtime validation is still required for actual target acquisition, player retaliation, guard positioning, navigation, melee timing, attack animation playback, multiplayer ownership, and performance.
- Recall/dismiss, resurrection, evolution, equipment upgrades, formation orders, and multi-unit selection are future army features; evolution now has a design specification but is not implemented.
