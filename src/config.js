export const TILE = 32;
export const WORLD_WIDTH = 60;
export const MIN_Y = -250;
export const MAX_Y = 400;
export const START = { cash: 150, fuel: 100, hull: 100, cargo: 8 };

export const MINERALS = [
  { id: "coal", name: "Coal", price: 18, minY: 4, color: "#292f36", tier: 0 },
  { id: "copper", name: "Copper", price: 35, minY: 8, color: "#bf7048", tier: 0 },
  { id: "iron", name: "Iron", price: 55, minY: 18, color: "#9ba8b5", tier: 0 },
  { id: "silver", name: "Silver", price: 90, minY: 34, color: "#d8e6e9", tier: 0 },
  { id: "gold", name: "Gold", price: 150, minY: 48, color: "#ffd157", tier: 1 },
  { id: "ruby", name: "Ruby", price: 240, minY: 72, color: "#f34d73", tier: 1 },
  { id: "emerald", name: "Emerald", price: 360, minY: 96, color: "#4be29b", tier: 1 },
  { id: "diamond", name: "Diamond", price: 600, minY: 125, color: "#75d9ff", tier: 2 },
  { id: "obsidian shard", name: "Obsidian Shard", price: 820, minY: 155, color: "#a48bff", tier: 2 },
  { id: "ocean crust", name: "Ocean Crust", price: 950, minY: 205, color: "#55bdd0", tier: 3 },
  { id: "giant pearl", name: "Giant Pearl", price: 1400, minY: 250, color: "#f6d8ff", tier: 3 },
  { id: "abyssal quartz", name: "Abyssal Quartz", price: 1900, minY: 290, color: "#7d95ff", tier: 3 },
  { id: "leviathan bone", name: "Leviathan Bone", price: 2500, minY: 335, color: "#e9c89b", tier: 3 },
  { id: "alien crystal", name: "Alien Crystal", price: 2200, minY: -180, color: "#80ffdb", tier: 4 },
  { id: "satellite core", name: "Satellite Core", price: 3200, minY: -100, color: "#f4a8ff", tier: 4 },
];

export const UPGRADE_COSTS = [100, 350, 900, 2500, 7000];
export const UPGRADES = {
  drill: { label: "Drill Bit", values: ["Standard", "Tungsten", "Plasma", "Abyssal", "Meteoric", "Quantum"], detail: "Drill faster and unlock harder materials." },
  hull: { label: "Hull & Shielding", values: [100, 180, 280, 390, 500, 600], detail: "More hull and safer pressure/radiation limits." },
  thruster: { label: "Thrusters & Hydro-Jets", values: ["Basic", "Vector", "Orbital", "Hydro-Jet", "Ion", "Quantum"], detail: "Increase lift and speed. Tier 2 reaches space; Tier 3 boosts underwater." },
  tank: { label: "Fuel & Life Support", values: [100, 180, 270, 350, 430, 500], detail: "Increase fuel and oxygen capacity; reduce passive fuel burn." },
  cargo: { label: "Cargo Bay", values: [8, 15, 23, 30, 38, 45], detail: "Carry more mineral items per expedition." },
};

export const CONSUMABLES = [
  { id: "fuel", name: "Reserve Fuel Cell", price: 50, detail: "Restores 50% of your current fuel capacity." },
  { id: "repair", name: "Hull Nanobots", price: 75, detail: "Restores 50% of your maximum hull." },
  { id: "charge", name: "Seismic Charge", price: 100, detail: "Clears a 3×3 area and safely collects ores." },
  { id: "teleport", name: "Emergency Teleporter", price: 250, detail: "Warps back to base with your cargo intact." },
];

export const TILE_INFO = {
  dirt: { color: "#67442e", hardness: 1 },
  granite: { color: "#59616c", hardness: 2 },
  obsidian: { color: "#282238", hardness: 3 },
  ocean: { color: "#31566a", hardness: 3 },
  lava: { color: "#e44d23", hardness: 99 },
  gas: { color: "#a4c86a", hardness: 1 },
  spaceRock: { color: "#69727e", hardness: 2 },
};

export const PHYSICS = {
  gravity: 12,
  waterGravity: 3,
  fuelBurn: [0.26, 0.22, 0.18, 0.15, 0.12, 0.1],
  drillSeconds: [0.8, 0.6, 0.42, 0.3, 0.2, 0.13],
};
