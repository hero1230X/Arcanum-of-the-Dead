# Arcanum of the Dead — 0.1.10

## Grimoire spell loadouts

- Add a validated, persistent three-slot spell loadout per player.
- Equip Soul Drain by default; Soul Mend, Sanguine Bolt, Withering Hex, and Legion Rally can be assigned from the Spellbook.
- Prevent duplicate spell assignment across slots.
- Add Grimoire pages to assign, replace, and clear slots with mobile-friendly ActionForms.
- Require server-side equipped-state validation before every focus-based spell cast.
- Unassigned focuses cannot spend resources, apply effects, award mastery, or start spell-service cooldowns.
- Keep Raise Dead as a Grimoire Necromancy action rather than a focus spell.
- Keep spell loadout persistence separate from player profile schema v4.

## Documentation and validation

- Update magic, roadmap, and implementation-status documentation.
- Add loadout validation, persistence, duplicate, failure, and cast-eligibility tests.
- Keep Minecraft Bedrock 1.26.70 and stable Script API dependencies.
- Android/Minecraft runtime acceptance remains outstanding.
