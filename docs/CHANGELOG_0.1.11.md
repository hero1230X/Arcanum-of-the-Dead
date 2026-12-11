# Arcanum of the Dead — 0.1.11

## Titles and legacy

- Add eight original player titles earned from permanent achievements and player-rank milestones.
- Derive unlocks from the existing profile rather than duplicating achievement or rank state.
- Store the selected title in a separate bounded player dynamic property.
- Add Titles & Legacy navigation to the Grimoire Dossier.
- Show active, available, and locked titles with their unlock requirements.
- Require an unlocked title before it can be selected.
- Keep titles cosmetic and identity-focused; they grant no combat stats, resources, rank progress, or army capacity.
- Preserve player profile schema v4 with no migration.

## Validation

- Add tests for derived unlocks, rank-earned titles, selection, invalid values, and failed persistence.
- Update player progression documentation and roadmap.
- Keep Minecraft Bedrock 1.26.70 and stable Script API dependencies.
- Android/Minecraft runtime acceptance remains outstanding.
