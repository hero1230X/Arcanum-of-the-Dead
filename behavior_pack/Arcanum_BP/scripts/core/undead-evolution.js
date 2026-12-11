export const UNDEAD_EVOLUTION_PROFILES = Object.freeze({
  oathbound_bulwark: Object.freeze({
    champion: Object.freeze({
      name: "Oathbound Bulwark",
      rank: "Champion",
      role: "Defensive guardian",
      legendaryForm: "Sepulchral Warden",
      stats: Object.freeze({ health: 48, attack: 7, movementSpeed: 0.22, followRange: 28 }),
      ability: Object.freeze({
        id: "aegis_ward",
        name: "Aegis Ward",
        kind: "defensive_aura",
        radius: 6,
        resistanceAmplifier: 0,
        description: "Grants Resistance I to its summoner and nearby registered allies within 6 blocks.",
      }),
      visualKey: "champion_oathbound_bulwark",
      texture: "textures/hero1230x/arcanum_of_the_dead/entities/skeleton_warrior_champion_oathbound_bulwark",
    }),
    legendary: Object.freeze({
      name: "Sepulchral Warden",
      rank: "Legendary",
      role: "Supreme bodyguard",
      legendaryForm: "Sepulchral Warden",
      stats: Object.freeze({ health: 64, attack: 8, movementSpeed: 0.22, followRange: 32 }),
      ability: Object.freeze({
        id: "sepulchral_ward",
        name: "Sepulchral Ward",
        kind: "defensive_aura",
        radius: 8,
        resistanceAmplifier: 1,
        description: "Projects Resistance II to its summoner and registered allies within 8 blocks.",
      }),
      visualKey: "legendary_sepulchral_warden",
      texture: "textures/hero1230x/arcanum_of_the_dead/entities/skeleton_warrior_legendary_sepulchral_warden",
    }),
  }),
  grave_reaver: Object.freeze({
    champion: Object.freeze({
      name: "Grave Reaver",
      rank: "Champion",
      role: "Offensive executioner",
      legendaryForm: "Soulrender Knight",
      stats: Object.freeze({ health: 40, attack: 9, movementSpeed: 0.30, followRange: 32 }),
      ability: Object.freeze({
        id: "executioners_rush",
        name: "Executioner's Rush",
        kind: "combat_surge",
        strengthAmplifier: 0,
        speedAmplifier: 0,
        combatWindowTicks: 80,
        description: "Gains Strength I and Speed I for 4 seconds after entering combat.",
      }),
      visualKey: "champion_grave_reaver",
      texture: "textures/hero1230x/arcanum_of_the_dead/entities/skeleton_warrior_champion_grave_reaver",
    }),
    legendary: Object.freeze({
      name: "Soulrender Knight",
      rank: "Legendary",
      role: "Legendary executioner",
      legendaryForm: "Soulrender Knight",
      stats: Object.freeze({ health: 48, attack: 12, movementSpeed: 0.32, followRange: 40 }),
      ability: Object.freeze({
        id: "soulrender_surge",
        name: "Soulrender Surge",
        kind: "combat_surge",
        strengthAmplifier: 1,
        speedAmplifier: 1,
        combatWindowTicks: 100,
        sweepRadius: 3.5,
        sweepTargets: 2,
        sweepDamageMultiplier: 0.4,
        sweepCooldownTicks: 30,
        description: "Gains Strength II and Speed II for 5 seconds after combat; each sweeping strike cleaves up to 2 nearby hostile monsters for 40% attack damage.",
      }),
      visualKey: "legendary_soulrender_knight",
      texture: "textures/hero1230x/arcanum_of_the_dead/entities/skeleton_warrior_legendary_soulrender_knight",
    }),
  }),
});

export function getUndeadEvolutionProfile(rank, evolutionPath) {
  if (evolutionPath !== "oathbound_bulwark" && evolutionPath !== "grave_reaver") return undefined;
  if (rank !== "champion" && rank !== "legendary") return undefined;
  return UNDEAD_EVOLUTION_PROFILES[evolutionPath][rank];
}

export function getEvolutionPathLabel(evolutionPath) {
  if (evolutionPath === "oathbound_bulwark") return "Oathbound Bulwark";
  if (evolutionPath === "grave_reaver") return "Grave Reaver";
  return undefined;
}

export function getLegendaryFormName(evolutionPath) {
  if (evolutionPath === "oathbound_bulwark") return "Sepulchral Warden";
  if (evolutionPath === "grave_reaver") return "Soulrender Knight";
  return undefined;
}
