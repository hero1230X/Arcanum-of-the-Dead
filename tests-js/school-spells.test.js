import test from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { createDefaultProfile, readProfile } from "../behavior_pack/Arcanum_BP/scripts/core/player-profile.js";
import { getPlayerProgress } from "../behavior_pack/Arcanum_BP/scripts/core/economy.js";
import { bindUndeadOwner } from "../behavior_pack/Arcanum_BP/scripts/core/army-ownership.js";
import { registerArmyUnit } from "../behavior_pack/Arcanum_BP/scripts/core/army-registry.js";
import { createSoulMendService, SOUL_MEND_CONFIG } from "../behavior_pack/Arcanum_BP/scripts/spells/soul-mend.js";
import { createSanguineBoltService, SANGUINE_BOLT_CONFIG } from "../behavior_pack/Arcanum_BP/scripts/spells/sanguine-bolt.js";
import { createWitheringHexService, WITHERING_HEX_CONFIG } from "../behavior_pack/Arcanum_BP/scripts/spells/withering-hex.js";
import { createLegionRallyService, LEGION_RALLY_CONFIG } from "../behavior_pack/Arcanum_BP/scripts/spells/legion-rally.js";

class FakeWorld {
  constructor() { this.properties = new Map(); }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) { this.properties.set(key, value); }
}

class FakePlayer {
  constructor(profile = createDefaultProfile()) {
    this.id = "player-1";
    this.typeId = "minecraft:player";
    this.isValid = true;
    this.properties = new Map([["arcanum:player_profile", JSON.stringify(profile)]]);
    this.messages = [];
    this.armyEntities = [];
    this.location = { x: 0, y: 64, z: 0 };
    this.health = {
      currentValue: 12,
      effectiveMax: 20,
      setCurrentValue(value) {
        if (value < 0 || value > this.effectiveMax) throw new Error("out of bounds");
        this.currentValue = value;
        return true;
      },
    };
    this.dimension = { getEntities: () => this.armyEntities };
    this.hits = [];
  }
  getDynamicProperty(key) { return this.properties.get(key); }
  setDynamicProperty(key, value) { this.properties.set(key, value); }
  getComponent(id) { return id === "minecraft:health" ? this.health : undefined; }
  getEntitiesFromViewDirection(options) { return this.hits; }
  sendMessage(message) { this.messages.push(message); }
}

class FakeTarget {
  constructor(id, { typeId = "minecraft:zombie", health = 20 } = {}) {
    this.id = id;
    this.typeId = typeId;
    this.isValid = true;
    this.families = typeId === "minecraft:passive"
      ? ["animal"]
      : typeId === "arcanum:skeleton_warrior"
        ? ["monster", "arcanum_undead"]
        : typeId === "minecraft:player" ? ["player"] : ["monster"];
    this.health = { currentValue: health, effectiveMax: 20 };
    this.effects = [];
    this.rejectDamage = false;
    this.throwDamage = false;
    this.rejectAllEffects = false;
  }
  getComponent(id) { return id === "minecraft:health" ? this.health : undefined; }
  matches(filter) {
    return filter.families.every((family) => this.families.includes(family)) &&
      !(filter.excludeFamilies || []).some((family) => this.families.includes(family));
  }
  applyDamage(amount) {
    if (this.throwDamage) throw new Error("ambiguous damage");
    if (this.rejectDamage) return false;
    this.health.currentValue = Math.max(0, this.health.currentValue - amount);
    return true;
  }
  addEffect(effectId, duration, options) {
    if (this.rejectAllEffects) throw new Error("effect rejected");
    this.effects.push({ effectId, duration, options });
  }
}

class FakeArmyUnit extends FakeTarget {
  constructor(id) {
    super(id, { typeId: "arcanum:skeleton_warrior", health: 32 });
    this.tags = new Set();
    this.properties = new Map();
    this.tameable = {
      isTamed: false,
      tamedToPlayerId: undefined,
      tame: (player) => {
        this.tameable.isTamed = true;
        this.tameable.tamedToPlayerId = player.id;
        return true;
      },
    };
  }
  getComponent(id) {
    if (id === "minecraft:tameable") return this.tameable;
    return super.getComponent(id);
  }
  setDynamicProperty(key, value) { this.properties.set(key, value); }
  getDynamicProperty(key) { return this.properties.get(key); }
  addTag(tag) { this.tags.add(tag); return true; }
  hasTag(tag) { return this.tags.has(tag); }
  triggerEvent() { return true; }
}

function hit(entity, distance = 3) { return { entity, distance }; }

test("Soul Mend heals a wounded caster, spends the shared resource, and advances Soulcraft", () => {
  const player = new FakePlayer();
  const result = createSoulMendService().cast(player, 100);
  assert.equal(result.ok, true);
  assert.equal(result.healed, 4);
  assert.equal(player.health.currentValue, 16);
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 50 - SOUL_MEND_CONFIG.cost);
  assert.equal(readProfile(player).profile.schoolMastery.soulcraft, 5);
});

test("Soul Mend clamps at max health, refuses full health for free, and enforces cooldown", () => {
  const player = new FakePlayer();
  player.health.currentValue = 19;
  const service = createSoulMendService();
  const cast = service.cast(player, 100);
  assert.equal(cast.ok, true);
  assert.equal(cast.healed, 1);
  const balance = getPlayerProgress(player).progress.necroticEnergy;
  assert.equal(service.cast(player, 101).error, "cooldown");
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, balance);
  const full = new FakePlayer();
  full.health.currentValue = 20;
  assert.equal(createSoulMendService().cast(full, 100).error, "already_at_full_health");
  assert.equal(getPlayerProgress(full).progress.necroticEnergy, 50);
});

test("Sanguine Bolt sacrifices health and energy only after valid target selection", () => {
  const player = new FakePlayer();
  const target = new FakeTarget("hostile");
  player.hits = [hit(target)];
  const result = createSanguineBoltService().cast(player, 100);
  assert.equal(result.ok, true);
  assert.equal(result.damage, SANGUINE_BOLT_CONFIG.damage);
  assert.equal(target.health.currentValue, 12);
  assert.equal(player.health.currentValue, 9);
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 40);
  assert.equal(readProfile(player).profile.schoolMastery.blood_magic, 5);
});

test("Sanguine Bolt refuses lethal sacrifice and refunds both costs when the target rejects damage", () => {
  const low = new FakePlayer();
  low.health.currentValue = 6;
  const lowTarget = new FakeTarget("low-target");
  low.hits = [hit(lowTarget)];
  assert.equal(createSanguineBoltService().cast(low, 100).error, "insufficient_health");
  assert.equal(low.health.currentValue, 6);
  assert.equal(getPlayerProgress(low).progress.necroticEnergy, 50);

  const player = new FakePlayer();
  const immune = new FakeTarget("immune");
  immune.rejectDamage = true;
  player.hits = [hit(immune)];
  assert.equal(createSanguineBoltService().cast(player, 100).error, "target_immune");
  assert.equal(player.health.currentValue, 12);
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 50);
  assert.equal(readProfile(player).profile.schoolMastery.blood_magic, 0);
});

test("Withering Hex applies both debuffs, spends energy, and advances Curses mastery", () => {
  const player = new FakePlayer();
  const target = new FakeTarget("cursed");
  player.hits = [hit(target)];
  const result = createWitheringHexService().cast(player, 100);
  assert.equal(result.ok, true);
  assert.deepEqual(result.effectsApplied, ["weakness", "slowness"]);
  assert.equal(target.effects.length, 2);
  assert.ok(target.effects.every((entry) => entry.duration === WITHERING_HEX_CONFIG.durationTicks));
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 32);
  assert.equal(readProfile(player).profile.schoolMastery.curses, 5);
});

test("Withering Hex refunds when both effect applications fail and rejects passive targets", () => {
  const player = new FakePlayer();
  const target = new FakeTarget("resistant");
  target.rejectAllEffects = true;
  player.hits = [hit(target)];
  assert.equal(createWitheringHexService().cast(player, 100).error, "effect_application_failed");
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 50);

  const passive = new FakeTarget("passive", { typeId: "minecraft:passive" });
  player.hits = [hit(passive)];
  assert.equal(createWitheringHexService().cast(player, 100).error, "no_valid_hostile_target");
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 50);
});

test("Legion Rally affects only same-owner registered living units", () => {
  const world = new FakeWorld();
  const player = new FakePlayer();
  const otherPlayer = new FakePlayer();
  otherPlayer.id = "player-2";
  const owned = new FakeArmyUnit("owned");
  const foreign = new FakeArmyUnit("foreign");
  const unregistered = new FakeArmyUnit("unregistered");
  assert.equal(bindUndeadOwner(owned, player).ok, true);
  assert.equal(bindUndeadOwner(foreign, otherPlayer).ok, true);
  assert.equal(bindUndeadOwner(unregistered, player).ok, true);
  assert.equal(registerArmyUnit(world, owned.id, player.id).ok, true);
  assert.equal(registerArmyUnit(world, foreign.id, otherPlayer.id).ok, true);
  player.armyEntities = [owned, foreign, unregistered];

  const result = createLegionRallyService().cast(world, player, 100);
  assert.equal(result.ok, true);
  assert.equal(result.buffedCount, 1);
  assert.equal(owned.effects.length, 2);
  assert.equal(foreign.effects.length, 0);
  assert.equal(unregistered.effects.length, 0);
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 25);
  assert.equal(readProfile(player).profile.schoolMastery.dominion, 5);
});

test("Legion Rally costs nothing and grants no mastery without a registered ally", () => {
  const world = new FakeWorld();
  const player = new FakePlayer();
  const unit = new FakeArmyUnit("owned-unregistered");
  bindUndeadOwner(unit, player);
  player.armyEntities = [unit];
  assert.equal(createLegionRallyService().cast(world, player, 100).error, "no_owned_undead_in_range");
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 50);
  assert.equal(readProfile(player).profile.schoolMastery.dominion, 0);
});

test("each spell focus JSON declares the registered server component and its recipe", () => {
  const definitions = [
    ["soul_mend_focus", "arcanum:soul_mend_focus_use", "arcanum_soul_mend_focus"],
    ["sanguine_bolt_focus", "arcanum:sanguine_bolt_focus_use", "arcanum_sanguine_bolt_focus"],
    ["withering_hex_focus", "arcanum:withering_hex_focus_use", "arcanum_withering_hex_focus"],
    ["legion_rally_focus", "arcanum:legion_rally_focus_use", "arcanum_legion_rally_focus"],
  ];
  for (const [itemId, componentId, iconId] of definitions) {
    const item = JSON.parse(readFileSync(new URL("../behavior_pack/Arcanum_BP/items/" + itemId + ".json", import.meta.url), "utf8"));
    const recipe = JSON.parse(readFileSync(new URL("../behavior_pack/Arcanum_BP/recipes/" + itemId + ".json", import.meta.url), "utf8"));
    assert.equal(item["minecraft:item"].description.identifier, "arcanum:" + itemId);
    assert.ok(item["minecraft:item"].components[componentId]);
    assert.equal(item["minecraft:item"].components["minecraft:icon"], iconId);
    assert.equal(recipe["minecraft:recipe_shaped"].description.identifier, "arcanum:" + itemId);
    assert.equal(recipe["minecraft:recipe_shaped"].result.item, "arcanum:" + itemId);
    assert.ok(recipe["minecraft:recipe_shaped"].unlock.some((entry) => entry.context === "AlwaysUnlocked"));
  }
});
