# Release 0.1.8 — Legion Memorial and resurrection

## Implemented

- Registered Skeleton Warrior deaths create bounded, persistent memorial records.
- Memorial records preserve owner, name, base tier, individual Battle Merit, rank, permanent Champion branch, pending rank notifications, and last known death location.
- The Grimoire exposes an owner-filtered Legion Memorial with explicit restoration confirmation.
- Resurrection restores the same individual progression and branch and reapplies the correct visual rank.
- Restoration costs 25 Necrotic Energy through the shared player ledger; Soul Essence is not charged.
- Restoration enforces the existing three-unit player cap and 128-unit world registry cap.
- The new entity is registered before its memorial record is consumed. A persisted entity ID supports cleanup recovery without a second spawn or second charge.
- Memorial storage is bounded to 64 records and 32 KiB; corrupt data fails closed.

## Preserved

- No changes to the Skeleton Warrior rank thresholds, merit awards, branch identities, stats, or abilities.
- No changes to player rank or school mastery.
- No Gravebound code, roster concepts, identifiers, models, textures, geometry, or animations.

## Acceptance status

Automated tests and Creator Tools validation are required before merge. Retail Minecraft Bedrock 1.26.70 Android acceptance remains outstanding.
