# Arcanum of the Dead — 0.1.9

## Player rank progression

- Add merit-based requirements for Initiate → Gravecaller → Necromancer → Deathweaver → Lich Lord → Death Sovereign.
- Requirements combine lifetime Soul Essence earned, total mastery across six schools, mastery spread across multiple schools, and rank-specific successful actions.
- Add rank progress and missing milestone display to the Grimoire Dossier.
- Add a separate review and confirmation before each promotion.
- Enforce rank requirements in the promotion service and shared economy promotion entry point.
- Promotions advance one rank only, preserve all other profile fields, and do not spend Soul Essence or Necrotic Energy.
- No automatic promotion, rank rewards, or new resource sinks are introduced.

## Compatibility and validation

- Keep player profile schema v4; no migration is required.
- Keep the existing six school tracks and their 0–1,000 mastery range.
- Keep Minecraft Bedrock 1.26.70 and stable Script API dependencies.
- Thresholds are provisional and require retail gameplay balance testing.
- Android/Minecraft runtime acceptance remains outstanding.
