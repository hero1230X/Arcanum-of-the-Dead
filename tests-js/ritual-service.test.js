import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultProfile, readProfile } from "../behavior_pack/Arcanum_BP/scripts/core/player-profile.js";
import { getPlayerProgress } from "../behavior_pack/Arcanum_BP/scripts/core/economy.js";
import { getRitualReadiness, isNearRitualTable, performRitual, RITUALS } from "../behavior_pack/Arcanum_BP/scripts/core/ritual-service.js";

class FakeStack {
  constructor(typeId, amount) { this.typeId = typeId; this.amount = amount; }
  clone() { return new FakeStack(this.typeId, this.amount); }
}

class FakeContainer {
  constructor(items = []) { this.size = 12; this.items = new Map(items); this.failSetAt = null; this.setCalls = 0; }
  getItem(slot) { return this.items.get(slot); }
  setItem(slot, stack) {
    this.setCalls += 1;
    if (this.failSetAt === this.setCalls) throw new Error("inventory write failed");
    if (stack === undefined) this.items.delete(slot);
    else this.items.set(slot, stack);
  }
  count(typeId) {
    let count = 0;
    for (const stack of this.items.values()) if (stack.typeId === typeId) count += stack.amount;
    return count;
  }
}

let nextPlayerId = 0;
class FakePlayer {
  constructor(items = [], energy = 50) {
    nextPlayerId += 1;
    this.id = "ritual-player-" + nextPlayerId;
    this.isValid = true;
    this.location = { x: 0.5, y: 64, z: 0.5 };
    this.table = true;
    this.dimension = {
      getBlock: ({ x, y, z }) => this.table && x === 0 && y === 64 && z === 0
        ? { typeId: "minecraft:enchanting_table" }
        : { typeId: "minecraft:air" },
    };
    this.inventory = new FakeContainer(items);
    this.properties = new Map([["arcanum:player_profile", JSON.stringify({ ...createDefaultProfile(), necroticEnergy: energy })]]);
    this.failProfileWrites = false;
    this.failRitualStateWrites = false;
    this.effects = [];
    this.effectResult = true;
    this.throwEffect = false;
  }
  getComponent(id) { return id === "minecraft:inventory" ? { container: this.inventory } : undefined; }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) {
    if (key === "arcanum:player_profile" && this.failProfileWrites) throw new Error("profile write failed");
    if (key === "arcanum:ritual_state" && this.failRitualStateWrites) throw new Error("ritual state write failed");
    this.properties.set(key, value);
  }
  addEffect(effect, duration, options) {
    if (this.throwEffect) throw new Error("effect outcome ambiguous");
    if (!this.effectResult) return false;
    this.effects.push({ effect, duration, options });
    return true;
  }
}

function materials() {
  return [
    [0, new FakeStack("minecraft:ghast_tear", 1)],
    [1, new FakeStack("minecraft:amethyst_shard", 2)],
    [2, new FakeStack("minecraft:bone", 4)],
    [3, new FakeStack("minecraft:soul_sand", 2)],
    [4, new FakeStack("minecraft:glowstone_dust", 1)],
    [5, new FakeStack("minecraft:iron_ingot", 1)],
  ];
}

test("Ritual Table detection requires an enchanting table within the station radius", () => {
  const player = new FakePlayer(materials());
  assert.equal(isNearRitualTable(player), true);
  player.table = false;
  assert.equal(isNearRitualTable(player), false);
});

test("Soul Convergence consumes exact ingredients and restores 30 Necrotic Energy", () => {
  const player = new FakePlayer(materials(), 50);
  const result = performRitual(player, "soul_convergence", 100);
  assert.equal(result.ok, true);
  assert.equal(result.energyRestored, 30);
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 80);
  assert.equal(player.inventory.count("minecraft:ghast_tear"), 0);
  assert.equal(player.inventory.count("minecraft:amethyst_shard"), 0);
  assert.equal(player.inventory.count("minecraft:bone"), 0);
  assert.equal(player.inventory.count("minecraft:soul_sand"), 2);
});

test("Soul Convergence refuses wasteful overflow before consuming ingredients", () => {
  const player = new FakePlayer(materials(), 80);
  assert.equal(performRitual(player, "soul_convergence", 100).error, "ritual_energy_near_cap");
  assert.equal(player.inventory.count("minecraft:ghast_tear"), 1);
  assert.equal(player.inventory.count("minecraft:bone"), 4);
});

test("missing ingredients and missing Ritual Table do not mutate inventory", () => {
  const player = new FakePlayer([[0, new FakeStack("minecraft:bone", 1)]]);
  assert.equal(performRitual(player, "soul_convergence", 100).error, "ritual_ingredients_missing");
  assert.equal(player.inventory.count("minecraft:bone"), 1);
  player.table = false;
  assert.equal(performRitual(player, "crypt_ward", 100).error, "ritual_table_required");
  assert.equal(player.inventory.count("minecraft:bone"), 1);
});

test("failed profile credit restores all consumed ingredients", () => {
  const player = new FakePlayer(materials(), 50);
  player.failProfileWrites = true;
  assert.equal(performRitual(player, "soul_convergence", 100).error, "profile_write_failed");
  assert.equal(player.inventory.count("minecraft:ghast_tear"), 1);
  assert.equal(player.inventory.count("minecraft:amethyst_shard"), 2);
  assert.equal(player.inventory.count("minecraft:bone"), 4);
  assert.equal(readProfile(player).profile.necroticEnergy, 50);
  assert.equal(JSON.parse(player.properties.get("arcanum:ritual_state")).cooldowns.soul_convergence, 0);
});

test("Crypt Ward applies Resistance I and consumes its ingredients", () => {
  const player = new FakePlayer(materials());
  const result = performRitual(player, "crypt_ward", 200);
  assert.equal(result.ok, true);
  assert.equal(result.effectApplied, "resistance");
  assert.deepEqual(player.effects[0], {
    effect: "resistance",
    duration: RITUALS.crypt_ward.effectDurationTicks,
    options: { amplifier: 0, showParticles: true },
  });
  assert.equal(player.inventory.count("minecraft:soul_sand"), 0);
  assert.equal(JSON.parse(player.properties.get("arcanum:ritual_state")).cooldowns.crypt_ward, 1400);
});

test("explicit effect rejection restores ritual ingredients", () => {
  const player = new FakePlayer(materials());
  player.effectResult = false;
  assert.equal(performRitual(player, "crypt_ward", 300).error, "ritual_effect_rejected");
  assert.equal(player.inventory.count("minecraft:soul_sand"), 2);
  assert.equal(player.inventory.count("minecraft:iron_ingot"), 1);
  assert.equal(JSON.parse(player.properties.get("arcanum:ritual_state")).cooldowns.crypt_ward, 0);
});

test("ambiguous effect exception does not refund ingredients or allow a free retry", () => {
  const player = new FakePlayer(materials());
  player.throwEffect = true;
  const result = performRitual(player, "crypt_ward", 400);
  assert.equal(result.error, "ritual_effect_ambiguous");
  assert.equal(result.ingredientsSpent, true);
  assert.equal(player.inventory.count("minecraft:soul_sand"), 0);
  assert.equal(JSON.parse(player.properties.get("arcanum:ritual_state")).cooldowns.crypt_ward, 1600);
});

test("failed inventory writes roll back earlier ingredient mutations", () => {
  const player = new FakePlayer(materials());
  player.inventory.failSetAt = 2;
  const result = performRitual(player, "soul_convergence", 500);
  assert.equal(result.error, "ritual_inventory_commit_failed");
  assert.equal(player.inventory.count("minecraft:ghast_tear"), 1);
  assert.equal(player.inventory.count("minecraft:amethyst_shard"), 2);
  assert.equal(player.inventory.count("minecraft:bone"), 4);
  assert.equal(JSON.parse(player.properties.get("arcanum:ritual_state")).cooldowns.soul_convergence, 0);
});

test("ritual cooldowns persist per player and remain independent per ritual", () => {
  const player = new FakePlayer(materials());
  assert.equal(performRitual(player, "soul_convergence", 600).ok, true);
  assert.equal(performRitual(player, "soul_convergence", 601).error, "ritual_cooldown");
  assert.equal(performRitual(player, "crypt_ward", 601).ok, true);
  const reloaded = new FakePlayer(materials());
  reloaded.properties = player.properties;
  assert.equal(performRitual(reloaded, "soul_convergence", 602).error, "ritual_cooldown");
});

test("failed ritual-state persistence blocks execution before consuming ingredients", () => {
  const player = new FakePlayer(materials());
  player.failRitualStateWrites = true;
  assert.equal(performRitual(player, "soul_convergence", 800).error, "ritual_state_write_failed");
  assert.equal(player.inventory.count("minecraft:ghast_tear"), 1);
  assert.equal(player.inventory.count("minecraft:bone"), 4);
});

test("corrupt ritual state fails closed without overwriting the saved value", () => {
  const player = new FakePlayer(materials());
  player.properties.set("arcanum:ritual_state", "{broken");
  assert.equal(performRitual(player, "soul_convergence", 900).error, "ritual_state_json_invalid");
  assert.equal(player.properties.get("arcanum:ritual_state"), "{broken");
  assert.equal(player.inventory.count("minecraft:ghast_tear"), 1);
});

test("unknown rituals are rejected without inventory changes", () => {
  const player = new FakePlayer(materials());
  assert.equal(performRitual(player, "unknown", 700).error, "ritual_unknown");
  assert.equal(player.inventory.count("minecraft:bone"), 4);
});
