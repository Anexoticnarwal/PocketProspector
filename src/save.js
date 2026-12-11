import { MAX_Y, MIN_Y, MINERALS, UPGRADES, WORLD_WIDTH } from "./config.js";

const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const isFiniteNumber = value => typeof value === "number" && Number.isFinite(value);
const isCount = value => Number.isSafeInteger(value) && value >= 0;

export function decodeSave(raw) {
  if (raw === null) return null;

  const data = JSON.parse(raw);
  if (!isRecord(data) || ![undefined, 1, 2].includes(data.version)) {
    throw new Error("Unsupported or invalid save format");
  }

  const player = data.player;
  if (!isRecord(player)) throw new Error("Save is missing player data");

  const upgrades = {};
  for (const id of Object.keys(UPGRADES)) {
    const tier = player.upgrades?.[id] ?? 0;
    if (!Number.isSafeInteger(tier) || tier < 0 || tier >= UPGRADES[id].values.length) {
      throw new Error(`Invalid ${id} upgrade tier in save`);
    }
    upgrades[id] = tier;
  }

  const maxHull = UPGRADES.hull.values[upgrades.hull];
  const maxFuel = UPGRADES.tank.values[upgrades.tank];
  const maxCargo = UPGRADES.cargo.values[upgrades.cargo];
  const boundedStats = [
    ["x", player.x, 0.4, WORLD_WIDTH - 0.4],
    ["y", player.y, MIN_Y + 0.4, MAX_Y - 0.4],
    ["cash", player.cash, 0, Number.MAX_SAFE_INTEGER],
    ["fuel", player.fuel, 0, maxFuel],
    ["hull", player.hull, 0, maxHull],
    ["oxygen", player.oxygen, 0, maxFuel],
  ];
  for (const [name, value, min, max] of boundedStats) {
    if (!isFiniteNumber(value) || value < min || value > max) {
      throw new Error(`Invalid ${name} value in save`);
    }
  }

  const mineralIds = new Set(MINERALS.map(mineral => mineral.id));
  if (!Array.isArray(player.inventory) || player.inventory.length > maxCargo ||
      player.inventory.some(id => !mineralIds.has(id))) {
    throw new Error("Invalid cargo inventory in save");
  }

  const items = {};
  for (const id of ["fuel", "repair", "charge", "teleport"]) {
    const count = player.items?.[id] ?? 0;
    if (!isCount(count)) throw new Error(`Invalid ${id} item count in save`);
    items[id] = count;
  }

  if (!Array.isArray(data.mined) || data.mined.length > WORLD_WIDTH * (MAX_Y - MIN_Y + 1)) {
    throw new Error("Invalid mined-tile data in save");
  }
  const mined = data.mined.map(key => {
    if (typeof key !== "string") throw new Error("Invalid mined-tile key in save");
    const match = /^(-?\d+),(-?\d+)$/.exec(key);
    if (!match) throw new Error("Invalid mined-tile key in save");
    const x = Number(match[1]);
    const y = Number(match[2]);
    if (!Number.isSafeInteger(x) || x < 0 || x >= WORLD_WIDTH ||
        !Number.isSafeInteger(y) || y < MIN_Y || y > MAX_Y) {
      throw new Error("Mined tile is outside the world");
    }
    return `${x},${y}`;
  });

  return {
    version: 2,
    player: {
      x: player.x,
      y: player.y,
      cash: player.cash,
      fuel: player.fuel,
      hull: player.hull,
      oxygen: player.oxygen,
      upgrades,
      inventory: [...player.inventory],
      items,
    },
    mined: [...new Set(mined)],
  };
}
