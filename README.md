# Arcanum of the Dead

A high-fantasy Minecraft Bedrock necromancy add-on built around a hybrid Necromancer: the player is a capable dark-magic combatant and the commander of an evolving undead force.

## Project status

**Foundation scaffold — not a playable add-on yet.** This commit establishes the pack layout, stable Script API dependency, shared-system architecture, documentation, and automated structural checks. It intentionally contains no finished creatures, spells, models, textures, or gameplay balance. Those will be designed and implemented as individual, validated features.

## Accepted direction

- **Combat identity:** hybrid Necromancer (personal magic and undead command).
- **Visual identity:** high fantasy, with clear visual hierarchy between common, elite, and legendary undead.
- **Target baseline:** Minecraft Bedrock 26.70.
- **Script API:** stable \`@minecraft/server\` 2.12.0; no preview/beta dependency is used by the foundation.

## Repository layout

- \`behavior_pack/Arcanum_BP/\` — entities, items, blocks, functions, and server-side scripts.
- \`resource_pack/Arcanum_RP/\` — client entities, geometry, animations, textures, particles, and sounds.
- \`docs/\` — design brief, architecture, roadmap, and quality gates.
- \`tools/\` — repeatable validation and \`.mcaddon\` packaging.
- \`tests/\` — structural regression tests.

## Validate locally

Requires Python 3.10 or newer. No third-party Python packages are required.

\`\`\`bash
python tools/validate_project.py
python -m unittest discover -s tests -v
\`\`\`

Build a package only after validation succeeds:

\`\`\`bash
python tools/package_addon.py
\`\`\`

The package is written to \`dist/arcanum_of_the_dead.mcaddon\`.

## Development rule

Gameplay systems must use shared services and canonical identifiers. Do not create parallel progression, soul, ownership, persistence, or army-capacity implementations inside individual creatures. Any feature that adds assets must include its complete BP/RP references and validation coverage in the same change.
