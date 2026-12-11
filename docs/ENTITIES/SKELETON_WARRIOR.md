# Skeleton Warrior — frontline undead

**Identifier:** \`arcanum:skeleton_warrior\`  
**Base species tier:** Tier 1  
**Visual direction:** high-fantasy rune-bound skeletal guard

## Base combat values

| Attribute | Standard baseline |
|---|---:|
| Health | 32 |
| Melee damage | 6 |
| Movement speed | 0.25 |
| Follow range | 28 blocks |
| Base attack cycle | 1.2 seconds |
| Per-player army limit | 3 |

## Individual advancement

Each summoned warrior has its own Battle Merit record. Cumulative thresholds are Standard (0), Advanced (100), Elite (300), Champion (650), and Legendary (1,000 plus a permanent Champion branch selection). A unit with 1,000 Merit but no branch choice remains Champion and retains its Elite appearance until the owner chooses.

The Grimoire roster displays each loaded owned warrior's rank and Merit. Its Champion evolution screen presents exactly two branch profiles. Selecting one requires an explicit confirmation and permanently locks that path. The other branch can never be selected for that warrior.

## The two permanent branches

### Oathbound Bulwark → Sepulchral Warden

| Form | Health | Melee damage | Movement | Follow range |
|---|---:|---:|---:|---:|
| Oathbound Bulwark (Champion) | 48 | 7 | 0.22 | 28 |
| Sepulchral Warden (Legendary) | 64 | 8 | 0.22 | 32 |

**Combat role:** defensive guardian, then supreme bodyguard.

**Champion ability — Aegis Ward:** continuously grants Resistance I to its summoner and nearby same-owner registered allies within 6 blocks.

**Legendary ability — Sepulchral Ward:** grants Resistance II to its summoner and registered allies within 8 blocks. The Warden has exceptional durability and remains near the summoner to protect them.

### Grave Reaver → Soulrender Knight

| Form | Health | Melee damage | Movement | Follow range |
|---|---:|---:|---:|---:|
| Grave Reaver (Champion) | 40 | 9 | 0.30 | 32 |
| Soulrender Knight (Legendary) | 48 | 12 | 0.32 | 40 |

**Combat role:** offensive executioner, then legendary pursuit knight.

**Champion ability — Executioner's Rush:** after dealing or receiving damage, gains Strength I and Speed I for 4 seconds.

**Legendary ability — Soulrender Surge:** after dealing or receiving damage, gains Strength II and Speed II for 5 seconds. Each sweeping strike also cleaves up to two additional hostile monsters within 3.5 blocks for 40% attack damage, with a 1.5-second cleave cooldown. Faster pursuit, heavier attacks, and a shorter attack cycle define its offensive role.

## Visual asset mapping

Seven render states are used: Standard, Advanced, Elite, Champion Oathbound Bulwark, Champion Grave Reaver, Legendary Sepulchral Warden, and Legendary Soulrender Knight. The four branch states each use a separate geometry identifier and dedicated 128×128 texture atlas. A Legendary form remains on the already selected Champion branch.

| Progression state | Render key |
|---|---|
| Standard | \`default\` |
| Advanced | \`advanced\` |
| Elite | \`elite\` |
| Champion Oathbound | \`champion_oathbound_bulwark\` |
| Champion Reaver | \`champion_grave_reaver\` |
| Legendary Warden | \`legendary_sepulchral_warden\` |
| Legendary Soulrender | \`legendary_soulrender_knight\` |

The render controller clamps \`query.variant\` to 0–6, making all seven render states reachable. Visual and combat-stat events are restored together from the persisted progression record. There is no generic Champion model: before a branch is chosen, the warrior retains the Elite appearance and base Elite combat values.

## Ownership, commands, and Merit integrity

- Only registered units with a verified summoner can be inspected or evolved.
- Follow, Guard, and Assault remain explicit Grimoire commands.
- The summoner is excluded from hostile-player targeting.
- Passive healing and branch abilities do not award Battle Merit.
- Oathbound defensive effects only affect the unit, its summoner, and same-owner registered warriors within the aura radius. Reaver surges affect only the evolved unit.

## Validation boundary

Automated tests cover rank thresholds, branch locking, profile stats, ability tiers, geometry and texture routing, all seven render variants, and safe progression persistence. CI and Creator Tools validation are required before merge. Visual appearance, texture read, animation alignment, AI behavior, effect strength, and balance still require a live Bedrock world test on the target version.
