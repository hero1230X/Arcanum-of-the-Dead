# Grimoire-led legion and first frontline unit

## Grimoire interface

- The player receives one non-craftable `hero1230x_arcanum_of_the_dead:grimoire` starter artifact when their inventory has room.
- Using the Grimoire opens two top-level sections: **Raise and Evolve Legion** and **Rituals, Schools & Spells**.
- The Legion section lists only the currently unlocked recruit: Skeleton Warrior (Tier 1, Standard).
- The **Raise Dead** action performs the summon through the server-side army service. There are no per-undead crafting recipes or separate command items.
- Follow, Guard, and Assault are explicit Grimoire orders. The player looks at an owned Skeleton Warrior within 10 blocks before selecting an order.
- Future recruits, evolution, rituals, and mastery are intended to unlock through research, encounters, rank, and ritual progression. Locked recruits must not appear as selectable summons.
- Undead rank and evolution are specified separately in [Undead Rank and Evolution Progression](UNDEAD_PROGRESSION_SPEC.md). The Grimoire remains the sole interface for selecting a Champion evolution.

## Ownership contract

- Every summonable Arcanum unit has a unique engine entity ID.
- The server tames the entity to its summoning player through the stable `minecraft:tameable` component API.
- The entity stores the owner's player ID in `arcanum:owner_id` and carries the `arcanum:summoned_undead` tag.
- A unit is considered owned only if the custom owner ID, the engine tame-owner ID, and the Arcanum summoned tag all agree.
- Display names are never used as owner identities.
- Client-supplied entity IDs and player names are not treated as proof of ownership.

## Persistent world registry

- Dynamic property: `arcanum:army_registry`.
- Schema version: `1`.
- Records contain only `entityId` and `ownerId`.
- Registry size: at most 128 unit records; per-player capacity: 3.
- The registry is bounded to 32 KiB and validates every record and duplicate entity ID before use.
- Malformed, oversized, duplicate, or unsupported registry data fails closed. The code never resets corrupt data to an empty roster.
- A dead Skeleton Warrior is removed from the registry on the server's entity-death event, freeing its slot even if its owner is offline.
- An entity is removed from the world if owner binding or registry persistence fails during summoning.

## Summoning and resource policy

- The introductory Raise Dead rite summons the unlocked Skeleton Warrior through the Grimoire.
- No Soul Essence is charged yet. Player profiles start with zero Soul Essence and the project does not yet have a validated earning loop; charging it now would create an impossible progression gate.
- The introductory rite is bounded by the three-unit per-player capacity and the 128-unit world registry cap.
- Soul Essence costs will be added only alongside a real, tested source of Soul Essence and explicit transaction tests.

## Orders

A Grimoire order is accepted only when:

1. The target is a Skeleton Warrior in the player's view within 10 blocks.
2. Its engine tame-owner ID and custom owner ID both match the player.
3. The target appears in the validated world registry under that same owner.
4. The requested order is exactly Follow, Guard, or Assault.

- **Follow:** follow the summoner and defend them against hostile monsters.
- **Guard:** keep random wandering close to the original summoning point and return toward that point when outside its home radius; still defend the summoner.
- **Assault:** follow the summoner and proactively attack nearby hostile monsters.

Unprovoked players are not generic targets. Hostile-player targeting is limited to three cases: a player attacks the summoner (`owner_hurt_by_target`), the summoner attacks a player (`owner_hurt_target`), or a player attacks the undead unit (`hurt_by_target`). Every player filter excludes the unit's owner with `is_owner: false`. Assault and Guard's proactive target scans remain restricted to hostile monsters. Order requests and registry writes run in the server script.

## Skeleton Warrior prototype

- Entity ID: `arcanum:skeleton_warrior`.
- Base tier: Tier 1; current rank: Standard.
- Health: 32 points.
- Melee damage: 6 points.
- Movement speed: 0.25.
- Follow range: 28 blocks.
- Three units per player; 128 units per world.
- The Grimoire's Raise Dead rite summons one warrior at a point in front of the summoner.

## Persistence and failure handling

- The entity is marked persistent so it does not despawn through normal distance rules.
- The owner engine association and custom owner property are checked together.
- A failed command transition does not silently update the stored command.
- If the new command cannot be persisted, the previous entity event is restored where possible.
- If the registry is unavailable, summon and command actions are rejected rather than bypassing the cap.
- A new entity is removed if its owner or registry cannot be verified at spawn time.

## Not implemented yet

- The universal undead rank, Battle Merit, automatic rank notifications, Champion choice, and branch-specific Legendary forms are design-only. See [Undead Rank and Evolution Progression](UNDEAD_PROGRESSION_SPEC.md).
- No recall/despawn, resurrection, equipment upgrade, multi-unit orders, or unlocked recruits beyond the Skeleton Warrior.
- No Soul Essence earning loop or summon cost.
- Offline owner cleanup beyond unit death is not implemented.
- The AI, home restrictions, named-event switching, pathing, form behavior, and animation playback still need in-game validation.
