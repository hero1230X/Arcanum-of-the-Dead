# Arcanum of the Dead

A high-fantasy Minecraft Bedrock necromancy add-on built around a hybrid Necromancer: the player is a capable dark-magic combatant and the commander of an evolving undead force.

## Project status

**Early gameplay prototype — not a complete add-on yet.** The repository now includes versioned player profiles, a centralized resource ledger, passive Necrotic Energy regeneration, and the first castable spell. The first frontline undead prototype and a Grimoire-driven summoning and command interface are now implemented; ranged/defensive units, progression unlocks, HUD, world content, and final polish remain outstanding.

## Accepted direction

- **Combat identity:** hybrid Necromancer (personal magic and undead command).
- **Visual identity:** high fantasy, with clear visual hierarchy between common, elite, and legendary undead.
- **Target baseline:** Minecraft Bedrock 26.70.
- **Script APIs:** stable `@minecraft/server` 2.12.0 and `@minecraft/server-ui` 2.4.0; no preview/beta dependency is used by the foundation.

## Current playable prototype

- New profiles start with 50 Necrotic Energy; the provisional cap is 100.
- Active players regenerate 2 Necrotic Energy every 2 seconds.
- Craft a **Soul Focus** from one amethyst shard, one bone, and one stick in a vertical column.
- Use the Soul Focus while looking at a living non-player target within 12 blocks to cast **Soul Drain**.
- Soul Drain costs 15 energy, deals 6 magic damage, restores up to 3 health, and has a 6-second cooldown.
- These are initial playtest values, not final balance decisions.
- Receive the **Grimoire of the Grave** as a non-craftable starter artifact. Open it to access **Raise and Evolve Legion** or **Rituals, Schools & Spells**.
- Perform the **Raise Dead** rite from the Grimoire to summon the unlocked Skeleton Warrior. The verified limit is three owned undead per player.
- Issue **Follow**, **Guard**, or **Assault** directly from the Grimoire while looking at one of your warriors within 10 blocks.
- Soul Essence is not charged for summoning until a real earning loop exists; the introductory rite is free.
- Summons and command changes are server-authoritative; the owner is verified against both Bedrock's tame-owner ID and the persistent army registry.
- The Skeleton Warrior's model, texture, and animations are a first-pass original Arcanum asset set. In-game AI and animation behavior still need testing.

## Repository layout

- `behavior_pack/Arcanum_BP/` — entities, items, blocks, functions, and server-side scripts.
- `resource_pack/Arcanum_RP/` — client entities, geometry, animations, textures, particles, and sounds.
- `docs/` — design brief, architecture, roadmap, and quality gates.
- `tools/` — repeatable validation and `.mcaddon` packaging.
- `tests/` — structural regression tests.

## Validate locally

Requires Python 3.10 or newer. No third-party Python packages are required.

```bash
python tools/validate_project.py
python -m unittest discover -s tests -v
npm test
```

Build a package only after validation succeeds:

```bash
python tools/package_addon.py
```

The package is written to `dist/arcanum_of_the_dead.mcaddon`.

## Development rule

Gameplay systems must use shared services and canonical identifiers. Do not create parallel progression, soul, ownership, persistence, or army-capacity implementations inside individual creatures. Any feature that adds assets must include its complete BP/RP references and validation coverage in the same change.
