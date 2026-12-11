import test from "node:test";
import assert from "node:assert/strict";
import { createDefaultProfile, readProfile } from "../behavior_pack/Arcanum_BP/scripts/core/player-profile.js";
import { adjustResource, getPlayerProgress } from "../behavior_pack/Arcanum_BP/scripts/core/economy.js";
import { setSpellLoadoutSlot } from "../behavior_pack/Arcanum_BP/scripts/core/spell-loadout.js";
import { createSoulDrainService, SOUL_DRAIN_CONFIG } from "../behavior_pack/Arcanum_BP/scripts/spells/soul-drain.js";
import { regenerateNecroticEnergy, MAGIC_REGENERATION, registerMagicSystem } from "../behavior_pack/Arcanum_BP/scripts/systems/magic-system.js";

class FakePlayer {
  constructor(profile = createDefaultProfile()) {
    this.id = "player-1";
    this.typeId = "minecraft:player";
    this.isValid = true;
    this.properties = new Map([["arcanum:player_profile", JSON.stringify(profile)]]);
    this.health = {
      currentValue: 17,
      effectiveMax: 20,
      setCurrentValue(value) {
        this.currentValue = Math.min(this.effectiveMax, Math.max(0, value));
        return true;
      },
    };
    this.hits = [];
    this.dimension = { getEntities: () => [] };
    this.messages = [];
  }
  getDynamicProperty(key) {
    return this.properties.get(key);
  }
  setDynamicProperty(key, value) {
    this.properties.set(key, value);
  }
  getComponent(id) {
    return id === "minecraft:health" ? this.health : undefined;
  }
  getEntitiesFromViewDirection(options) {
    assert.equal(options.maxDistance, SOUL_DRAIN_CONFIG.range);
    return this.hits;
  }
  sendMessage(message) {
    this.messages.push(message);
  }
}

class FakeTarget {
  constructor(id, health = 20) {
    this.id = id;
    this.typeId = "minecraft:zombie";
    this.isValid = true;
    this.health = {
      currentValue: health,
      effectiveMax: 20,
    };
    this.damageCalls = [];
    this.rejectDamage = false;
    this.throwDamage = false;
  }
  getComponent(id) {
    return id === "minecraft:health" ? this.health : undefined;
  }
  matches(filter) { return filter.families.includes("monster") && this.typeId !== "arcanum:skeleton_warrior"; }
  addEffect() { this.effectsApplied = (this.effectsApplied || 0) + 1; }
  applyDamage(amount, options) {
    this.damageCalls.push({ amount, options });
    if (this.throwDamage) throw new Error("simulated engine exception");
    if (this.rejectDamage) return false;
    this.health.currentValue = Math.max(0, this.health.currentValue - amount);
    return true;
  }
}

function targetHit(target, distance) {
  return { entity: target, distance };
}

test("new profiles begin with the provisional Necrotic Energy reserve", () => {
  const player = new FakePlayer(createDefaultProfile());
  assert.equal(readProfile(player).profile.necroticEnergy, 50);
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 50);
});

test("Necrotic Energy credits clamp at the configured cap", () => {
  const player = new FakePlayer();
  assert.equal(adjustResource(player, "necrotic_energy", 1000, "credit").ok, true);
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 100);
  assert.equal(adjustResource(player, "necrotic_energy", 20, "credit").ok, true);
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 100);
});

test("regeneration adds energy only below the cap", () => {
  const player = new FakePlayer();
  assert.equal(regenerateNecroticEnergy(player).ok, true);
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, MAGIC_REGENERATION.amount + 50);
  adjustResource(player, "necrotic_energy", 100, "credit");
  const before = getPlayerProgress(player).progress.necroticEnergy;
  assert.equal(regenerateNecroticEnergy(player).error, "resource_at_cap");
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, before);
});

test("Soul Drain damages the nearest valid target, spends energy, and heals safely", () => {
  const player = new FakePlayer();
  const far = new FakeTarget("far");
  const near = new FakeTarget("near");
  player.hits = [targetHit(far, 8), targetHit(near, 3)];
  const result = createSoulDrainService().cast(player, 100);

  assert.equal(result.ok, true);
  assert.equal(result.targetId, "near");
  assert.equal(near.health.currentValue, 14);
  assert.equal(far.health.currentValue, 20);
  assert.equal(player.health.currentValue, 20);
  assert.equal(result.healed, 3);
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 35);
  assert.equal(near.damageCalls[0].options.cause, "magic");
  assert.equal(near.damageCalls[0].options.damagingEntity, player);
  assert.equal(readProfile(player).profile.schoolMastery.death_magic, 5);
});

test("Soul Drain does not spend energy when no valid target exists", () => {
  const player = new FakePlayer();
  const result = createSoulDrainService().cast(player, 100);
  assert.equal(result.error, "no_valid_target");
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 50);
});

test("Soul Drain ignores players and entities without health", () => {
  const player = new FakePlayer();
  const otherPlayer = new FakeTarget("other-player");
  otherPlayer.typeId = "minecraft:player";
  const item = { id: "item", typeId: "minecraft:item", isValid: true };
  item.getComponent = () => undefined;
  player.hits = [targetHit(otherPlayer, 1), targetHit(item, 2)];
  const result = createSoulDrainService().cast(player, 100);
  assert.equal(result.error, "no_valid_target");
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 50);
});

test("insufficient energy prevents target damage", () => {
  const player = new FakePlayer({ ...createDefaultProfile(), necroticEnergy: 14 });
  const target = new FakeTarget("target");
  player.hits = [targetHit(target, 2)];
  const result = createSoulDrainService().cast(player, 100);
  assert.equal(result.error, "insufficient_energy");
  assert.equal(target.damageCalls.length, 0);
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 14);
});

test("cooldown is enforced per player and expires after the configured ticks", () => {
  const player = new FakePlayer();
  const target = new FakeTarget("target");
  player.hits = [targetHit(target, 2)];
  const service = createSoulDrainService();
  assert.equal(service.cast(player, 100).ok, true);
  assert.equal(service.cast(player, 101).error, "cooldown");
  assert.equal(service.cast(player, 100 + SOUL_DRAIN_CONFIG.cooldownTicks).ok, true);
});

test("an immune target causes an exact resource refund", () => {
  const player = new FakePlayer();
  const target = new FakeTarget("immune");
  target.rejectDamage = true;
  player.hits = [targetHit(target, 2)];
  const result = createSoulDrainService().cast(player, 100);
  assert.equal(result.error, "target_immune");
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 50);
});

test("ambiguous engine damage failure does not refund and cannot duplicate energy", () => {
  const player = new FakePlayer();
  const target = new FakeTarget("faulty");
  target.throwDamage = true;
  player.hits = [targetHit(target, 2)];
  const result = createSoulDrainService().cast(player, 100);
  assert.equal(result.error, "damage_execution_failed");
  assert.equal(result.energySpent, true);
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 35);
});

test("healing never exceeds effective maximum health", () => {
  const player = new FakePlayer();
  player.health.currentValue = 19;
  const target = new FakeTarget("target");
  player.hits = [targetHit(target, 2)];
  const result = createSoulDrainService().cast(player, 100);
  assert.equal(result.healed, 1);
  assert.equal(player.health.currentValue, 20);
});

test("unassigned focus items cannot cast, spend resources, or apply effects", () => {
  const registered = new Map();
  const system = {
    currentTick: 10,
    beforeEvents: { startup: { subscribe(callback) {
      callback({ itemComponentRegistry: { registerCustomComponent(id, component) { registered.set(id, component); } } });
    } } },
  };
  registerMagicSystem(system, { getAllPlayers: () => [] });
  const player = new FakePlayer();
  registered.get("arcanum:soul_mend_focus_use").onUse({ source: player });
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 50);
  assert.equal(player.health.currentValue, 17);
  assert.match(player.messages.at(-1), /not equipped/i);
});

test("equipping a focus in the Grimoire loadout enables its spell service", () => {
  const registered = new Map();
  const system = {
    currentTick: 10,
    beforeEvents: { startup: { subscribe(callback) {
      callback({ itemComponentRegistry: { registerCustomComponent(id, component) { registered.set(id, component); } } });
    } } },
  };
  registerMagicSystem(system, { getAllPlayers: () => [] });
  const player = new FakePlayer();
  assert.equal(setSpellLoadoutSlot(player, 1, "soul_mend").ok, true);
  registered.get("arcanum:soul_mend_focus_use").onUse({ source: player });
  assert.equal(getPlayerProgress(player).progress.necroticEnergy, 32);
  assert.equal(player.health.currentValue, 20);
  assert.match(player.messages.at(-1), /Soul Mend restored 3 health/i);
});

test("startup registers every spell focus component exactly once", () => {
  const registered = new Map();
  const system = {
    currentTick: 10,
    beforeEvents: {
      startup: {
        subscribe(callback) {
          callback({
            itemComponentRegistry: {
              registerCustomComponent(id, component) {
                assert.equal(registered.has(id), false);
                registered.set(id, component);
              },
            },
          });
        },
      },
    },
  };
  const world = { getAllPlayers: () => [] };
  registerMagicSystem(system, world);
  assert.deepEqual([...registered.keys()].sort(), [
    "arcanum:legion_rally_focus_use",
    "arcanum:sanguine_bolt_focus_use",
    "arcanum:soul_focus_use",
    "arcanum:soul_mend_focus_use",
    "arcanum:withering_hex_focus_use",
  ]);
});
