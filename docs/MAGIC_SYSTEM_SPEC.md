# Magic system — first playable loop

## Current prototype values

These are initial playtest values, not final balance decisions.

| Rule | Prototype value |
|---|---:|
| Starting Necrotic Energy | 50 |
| Maximum Necrotic Energy | 100 |
| Passive regeneration | 2 energy every 40 ticks (2 seconds) |
| Soul Drain cost | 15 Necrotic Energy |
| Soul Drain range | 12 blocks |
| Soul Drain damage | 6 health points |
| Soul Drain healing | Up to 3 health points |
| Soul Drain cooldown | 120 ticks (6 seconds) |

## Soul Focus

- Item identifier: `arcanum:soul_focus`.
- Use the Soul Focus to cast Soul Drain at the nearest valid living entity in the player's line of sight.
- The focus is not consumed.
- The item has a six-second use cooldown, with a matching server-side cooldown after a successful hit.
- Crafting recipe: one amethyst shard, one bone, and one stick in a vertical column.
- The initial icon temporarily reuses the vanilla stick texture; a dedicated high-fantasy icon remains an art task.

## Soul Drain behavior

1. Validate the caster and server-side cooldown.
2. Read the player's server-side profile.
3. Require the full Necrotic Energy cost before attempting the spell.
4. Raycast up to 12 blocks and select the nearest valid entity with a living health component.
5. Players are excluded from targeting in this first pass. This prevents accidental PvP while multiplayer ownership and consent rules are not yet designed.
6. Deduct energy through the shared economy ledger.
7. Apply 6 magic damage. If the target rejects the damage, refund the cost through the same ledger.
8. On a successful hit, restore up to 3 health points to the caster, capped by their effective maximum health.
9. Start the server-side cooldown only after a successful hit.

An exception during damage resolution is treated as ambiguous: the cost is not refunded automatically, to avoid duplicating value if the engine applied damage before throwing. The player receives an explicit failure message.

## Regeneration and persistence

- Regeneration runs on the server at a fixed 40-tick interval.
- Only active players regenerate; offline regeneration is not implemented.
- The central ledger clamps Necrotic Energy credits and refunds at 100.
- Corrupt profiles are skipped and never replaced with default data.
- The profile remains attached to the player entity and survives ordinary respawn behavior.

## Current limitations

- No HUD or visible resource bar.
- No spell selection wheel or multiple spell slots.
- No player-versus-player targeting.
- No Soul Essence earning loop, spell progression, or rank unlocks.
- Undead summoning and orders are accessed through the Grimoire; evolution and additional recruits remain unimplemented.
- No final Soul Focus art; the icon is a temporary vanilla-texture placeholder.
- Values require in-game balance testing after automated checks pass.

New spells must use the same profile, resource ledger, cooldown/validation pattern, and server-authoritative execution path. Do not create parallel resource stores or client-authoritative spell damage.
