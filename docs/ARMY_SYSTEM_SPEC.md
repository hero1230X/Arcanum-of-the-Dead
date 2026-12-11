# Army ownership and first frontline unit

## Ownership contract

- Every summonable Arcanum unit has a unique engine entity ID.
- The server tames the entity to its summoning player through the stable `minecraft:tameable` component API.
- The entity stores the owner's player ID in `arcanum:owner_id` and carries the `arcanum:summoned_undead` tag.
- A unit is considered owned only if the custom owner ID, the engine tame-owner ID, and the Arcanum summoned tag all agree.
- Display names are never used as owner identities.
- Item inputs, player names, and client-supplied entity IDs are not treated as proof of ownership.

## Persistent world registry

- Dynamic property: `arcanum:army_registry`.
- Schema version: `1`.
- Records contain only `entityId` and `ownerId`.
- Registry size: at most 128 unit records; per-player capacity: 3.
- The registry is bounded to 32 KiB and validates every record and duplicate entity ID before use.
- Malformed, oversized, duplicate, or unsupported registry data fails closed. The code never resets corrupt data to an empty roster.
- A dead Skeleton Warrior is removed from the registry on the server's entity-death event, freeing its slot even if its owner is offline.
- An entity is removed from the world if owner binding or registry persistence fails during summoning.

## Commands

The Command Seal targets the nearest Skeleton Warrior in the player's view up to 10 blocks. A command is accepted only when:

1. The target is a Skeleton Warrior.
2. Its engine tame-owner ID and custom owner ID both match the player.
3. The target appears in the validated world registry under that same owner.

Valid uses cycle the unit through:

- **Follow:** follow the summoner and defend them against hostile monsters.
- **Guard:** keep random wandering close to the original summoning point and return toward that point when outside its home radius; still defend the summoner.
- **Assault:** follow the summoner and proactively attack nearby hostile monsters.

Players are excluded from all unit acquisition filters. All order requests and registry writes run in the server script.

## Skeleton Warrior prototype

- Entity ID: `arcanum:skeleton_warrior`.
- Health: 32 points.
- Melee damage: 6 points.
- Movement speed: 0.25.
- Follow range: 28 blocks.
- Three units per player; 128 units per world.
- Bone Sigil summons one warrior at a point in front of the summoner.
- The Bone Sigil is reusable and has an eight-second item cooldown.
- Bone Sigil recipe: amethyst shard + bone + iron ingot, arranged vertically.
- Command Seal recipe: amethyst shard + compass + gold ingot, arranged vertically.
- Command Seal has a short item cooldown to prevent repeated-use spam.

All combat values and recipes are first-pass prototype choices.

## Persistence and failure handling

- The entity is marked persistent so it does not despawn through normal distance rules.
- The owner engine association and custom owner property are checked together.
- A failed command transition does not silently update the stored command.
- If the new command cannot be persisted, the previous entity event is restored where possible.
- If the registry is unavailable, summon and command actions are rejected rather than bypassing the cap.
- A new entity is removed if its owner or registry cannot be verified at spawn time.

## Not implemented yet

- No Soul Essence summoning cost: the addon does not yet have a Soul Essence earning loop. The three-unit cap is the temporary balance and abuse boundary.
- No recall/despawn, resurrection, evolution, equipment upgrade, command wheel, target-marking, or multi-unit orders.
- Offline owner cleanup beyond unit death is not implemented.
- The AI, home restrictions, named-event switching, pathing, and animation playback still need in-game validation.
