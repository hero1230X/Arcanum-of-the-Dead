import test from "node:test";
import assert from "node:assert/strict";
import {
  getEvolutionPathLabel,
  getLegendaryFormName,
  getUndeadEvolutionProfile,
  UNDEAD_EVOLUTION_PROFILES,
} from "../behavior_pack/Arcanum_BP/scripts/core/undead-evolution.js";

test("the Champion branch offers exactly the two authored paths", () => {
  assert.deepEqual(Object.keys(UNDEAD_EVOLUTION_PROFILES), [
    "oathbound_bulwark",
    "grave_reaver",
  ]);
  assert.equal(getEvolutionPathLabel("oathbound_bulwark"), "Oathbound Bulwark");
  assert.equal(getEvolutionPathLabel("grave_reaver"), "Grave Reaver");
  assert.equal(getEvolutionPathLabel("soulbound_marshal"), undefined);
});

test("Oathbound Bulwark develops into Sepulchral Warden with stronger defensive stats", () => {
  const champion = getUndeadEvolutionProfile("champion", "oathbound_bulwark");
  const legendary = getUndeadEvolutionProfile("legendary", "oathbound_bulwark");
  assert.equal(champion.name, "Oathbound Bulwark");
  assert.equal(champion.role, "Defensive guardian");
  assert.equal(champion.stats.health, 48);
  assert.equal(champion.stats.attack, 7);
  assert.equal(champion.ability.kind, "defensive_aura");
  assert.equal(champion.ability.resistanceAmplifier, 0);
  assert.equal(champion.ability.radius, 6);
  assert.equal(legendary.name, "Sepulchral Warden");
  assert.equal(legendary.stats.health, 64);
  assert.equal(legendary.stats.attack, 8);
  assert.equal(legendary.ability.resistanceAmplifier, 1);
  assert.equal(legendary.ability.radius, 8);
  assert.equal(getLegendaryFormName("oathbound_bulwark"), "Sepulchral Warden");
});

test("Grave Reaver develops into Soulrender Knight with stronger combat surges", () => {
  const champion = getUndeadEvolutionProfile("champion", "grave_reaver");
  const legendary = getUndeadEvolutionProfile("legendary", "grave_reaver");
  assert.equal(champion.name, "Grave Reaver");
  assert.equal(champion.role, "Offensive executioner");
  assert.equal(champion.stats.attack, 9);
  assert.equal(champion.stats.movementSpeed, 0.30);
  assert.equal(champion.ability.kind, "combat_surge");
  assert.equal(champion.ability.strengthAmplifier, 0);
  assert.equal(legendary.name, "Soulrender Knight");
  assert.equal(legendary.stats.attack, 12);
  assert.equal(legendary.stats.movementSpeed, 0.32);
  assert.equal(legendary.ability.strengthAmplifier, 1);
  assert.equal(legendary.ability.speedAmplifier, 1);
  assert.equal(legendary.ability.sweepRadius, 3.5);
  assert.equal(legendary.ability.sweepTargets, 2);
  assert.equal(legendary.ability.sweepDamageMultiplier, 0.4);
  assert.equal(legendary.ability.sweepCooldownTicks, 30);
  assert.equal(getLegendaryFormName("grave_reaver"), "Soulrender Knight");
});

test("evolution lookup rejects pre-Champion and unknown path states", () => {
  assert.equal(getUndeadEvolutionProfile("standard", "oathbound_bulwark"), undefined);
  assert.equal(getUndeadEvolutionProfile("elite", "grave_reaver"), undefined);
  assert.equal(getUndeadEvolutionProfile("legendary", null), undefined);
  assert.equal(getUndeadEvolutionProfile("champion", "unknown"), undefined);
});
