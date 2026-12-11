# Skeleton Warrior — frontline undead design sheet

**Identifier:** `arcanum:skeleton_warrior`  
**Role:** frontline protector / first summonable undead  
**Base species tier:** Tier 1  
**Visual direction:** high-fantasy rune-bound skeletal guard

## Baseline combat values

| Attribute | Release baseline |
|---|---:|
| Health | 32 points (16 hearts) |
| Melee damage | 6 points (3 hearts) |
| Movement speed | 0.25 |
| Follow range | 28 blocks |
| Melee attack cooldown | 1.2 seconds |
| Per-player army limit | 3 |

These are the authored baseline values. Final balance still requires gameplay testing.

## Appearance and animation

- Original humanoid skeletal model with a readable skull, rib/torso mass, arms, legs, sword, and shield.
- Standard model has a 64×64 texture atlas.
- Advanced and Elite use separate high-fantasy geometry variants and 128×128 material atlases.
- Art palette: weathered ivory bone, dark forged steel, antique bronze/gold trim, teal soul-runes, and deep burgundy cloth.
- Idle, walk, and melee attack animations use the same named body/limb/equipment bones across Standard, Advanced, and Elite.
- No Gravebound mesh, geometry, texture, animation, identifier, or other assets are used.

## Rank-based visual models

| Progression rank | Model | Visual treatment |
|---|---|---|
| **Standard** | Standard skeletal guard | Original baseline model with modest armor and simple sword/shield. |
| **Advanced** | Reinforced graveguard | Layered breastplate and backplate, raised pauldrons, forearm vambraces, plated knees and greaves, a reinforced rune shield, broader soul-forged blade, and split burgundy mantle. |
| **Elite** | Armoured skeletal knight | Full knight harness with multi-layer breastplate, heavy pauldrons, enclosed arm and leg plates, crowned open-faced helm, tower shield, broad soul-forged sword, and war mantle. The silhouette is deliberately much more armoured than the base skeleton. |
| **Champion — Oathbound Bulwark** | Oathbound Bulwark | Defensive Champion transformation with an enlarged shield, reinforced shoulder armour, and a guardian silhouette. |
| **Champion — Grave Reaver** | Grave Reaver | Offensive Champion transformation with a horned skull crest, aggressive blade profile, and executioner silhouette. |
| **Legendary — Oathbound Bulwark** | Sepulchral Warden | Final defensive form: an even larger ward-bearing shield, reinforced mantle, and a protective ward crest. |
| **Legendary — Grave Reaver** | Soulrender Knight | Final offensive form: an extended soul-blade, pronounced horned crest, and reinforced executioner silhouette. |

- Standard remains the original 14-cube geometry; Advanced contains 82 cubes; Elite contains 111 cubes. The two Champion branch models and their Legendary final forms are four separate meshes.
- Champion and Legendary meshes currently reuse the Elite 128×128 atlas; dedicated branch-specific texture painting remains outstanding.
- The Champion choice is permanent. Oathbound Bulwark always advances to Sepulchral Warden; Grave Reaver always advances to Soulrender Knight. There is no generic Champion model: until the player chooses, the unit retains its Elite appearance.
- The branch-specific meshes preserve the shared animated body/limb/equipment bone names. Final Legendary forms add distinct geometry to their selected Champion branch.
- A server-side rank event updates `minecraft:variant`; the render controller selects the matching geometry and texture.
- Geometry and atlas variants do not modify health, melee damage, movement speed, collision dimensions, attack timing, or AI.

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
- To issue an order, open the Grimoire's **Raise and Evolve Legion** section and target an owned Skeleton Warrior within 10 blocks. Select **Follow**, **Guard**, or **Assault** directly.
- Only the verified summoning owner can issue an order. The selected order is stored on the unit and applied through its named behavior event.


## Summoning, ownership, and persistence

- The Grimoire's Raise Dead rite summons one unlocked Skeleton Warrior in front of the user. No separate summoning item or crafting recipe is used.
- The unit is tamed to the summoning player through the stable `EntityTameableComponent.tame(player)` API.
- Ownership checks require both the engine tame-owner ID and the unit's custom owner property.
- A bounded world-level roster records entity IDs and owner IDs. The registry caps the army at 128 units globally and 3 per player.
- Unit death removes the entity from the registry, freeing its capacity slot.
- Invalid/corrupt registry data fails closed; summoning and commands are rejected rather than replacing the data.

## Remaining validation

- Automated validation checks JSON structure, model identifiers, bone names, UV bounds, render/behavior references, atlas PNG dimensions, and rank-to-visual dispatch.
- Creator Tools validation is required for Bedrock resource/behavior-pack compatibility.
- Minecraft runtime validation is still required for model rendering, texture appearance, attachment alignment, idle/walk/attack animation playback, multiple-unit performance, and rank changes in an actual world.
- Both Champion branch geometries and both corresponding Legendary final-form geometries are authored; dedicated textures, visual inspection, and animation refinement remain outstanding.
- The progression core locks one Champion branch and immediately applies its Champion model (or its Legendary final model if the unit has already reached 1,000 Merit). The Grimoire's two-choice profile screen remains to be connected.
- Recall/dismiss, resurrection, evolution, equipment upgrades, formation orders, and multi-unit selection remain future army features.
