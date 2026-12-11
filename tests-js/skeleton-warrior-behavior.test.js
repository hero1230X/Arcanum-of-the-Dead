import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const entity = JSON.parse(readFileSync(new URL("../behavior_pack/Arcanum_BP/entities/skeleton_warrior.json", import.meta.url), "utf8"))["minecraft:entity"];
const client = JSON.parse(readFileSync(new URL("../resource_pack/Arcanum_RP/entity/skeleton_warrior.entity.json", import.meta.url), "utf8"))["minecraft:client_entity"].description;
const controller = JSON.parse(readFileSync(new URL("../resource_pack/Arcanum_RP/animation_controllers/skeleton_warrior.animation_controllers.json", import.meta.url), "utf8")).animation_controllers["controller.animation.hero1230x_arcanum_of_the_dead.skeleton_warrior"];
const animations = JSON.parse(readFileSync(new URL("../resource_pack/Arcanum_RP/animations/skeleton_warrior.animation.json", import.meta.url), "utf8")).animations;

function hasPlayerRetaliation(behavior) {
  const entries = entity.components[behavior].entity_types;
  return entries.some((entry) =>
    entry.filters?.all_of?.some((filter) => filter.test === "is_family" && filter.subject === "other" && filter.value === "player") &&
    entry.filters.all_of.some((filter) => filter.test === "is_owner" && filter.subject === "other" && filter.value === false)
  );
}

test("warrior retaliates against players who attack it", () => {
  assert.equal(hasPlayerRetaliation("minecraft:behavior.hurt_by_target"), true);
});

test("warrior protects its owner from hostile players and assists against players the owner attacks", () => {
  assert.equal(hasPlayerRetaliation("minecraft:behavior.owner_hurt_by_target"), true);
  assert.equal(hasPlayerRetaliation("minecraft:behavior.owner_hurt_target"), true);
});

test("guard order acquires hostile monsters within its defense radius", () => {
  const target = entity.component_groups["arcanum:command_guard"]["minecraft:behavior.nearest_attackable_target"];
  assert.equal(target.within_radius, 12);
  assert.equal(target.entity_types[0].max_dist, 10);
});

test("melee attack animation is registered and reachable from idle and walk states", () => {
  const attackId = "animation.hero1230x_arcanum_of_the_dead.skeleton_warrior.attack";
  assert.ok(animations[attackId]);
  assert.equal(client.animations.attack, attackId);
  assert.equal(controller.states.attack.animations[0], "attack");
  assert.ok(controller.states.idle.transitions.some((entry) => Object.hasOwn(entry, "attack")));
  assert.ok(controller.states.walk.transitions.some((entry) => Object.hasOwn(entry, "attack")));
});

test("sword damage timing matches the authored attack animation", () => {
  const attack = entity.components["minecraft:behavior.delayed_attack"];
  const attackId = "animation.hero1230x_arcanum_of_the_dead.skeleton_warrior.attack";
  assert.equal(attack.attack_duration, 1.2);
  assert.equal(attack.hit_delay_pct, 0.42);
  assert.equal(animations[attackId].animation_length, attack.attack_duration);
  assert.equal(attack.sound_event, "attack.strong");
  assert.equal(controller.states.idle.transitions[0].attack, "query.is_delayed_attacking");
  assert.equal(controller.states.walk.transitions[0].attack, "query.is_delayed_attacking");
  assert.ok(controller.states.attack.transitions.every((entry) => Object.values(entry)[0].includes("query.all_animations_finished")));
});

test("proactive Guard and Assault scans do not hunt nearby players", () => {
  for (const groupId of ["arcanum:command_guard", "arcanum:command_assault"]) {
    const target = entity.component_groups[groupId]["minecraft:behavior.nearest_attackable_target"];
    const hasPlayerTarget = target.entity_types.some((entry) =>
      entry.filters?.all_of?.some((filter) =>
        filter.test === "is_family" && filter.subject === "other" && filter.value === "player"
      )
    );
    assert.equal(hasPlayerTarget, false);
  }
});
