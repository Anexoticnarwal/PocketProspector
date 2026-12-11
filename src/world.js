import { MINERALS, MIN_Y, MAX_Y, TILE_INFO, WORLD_WIDTH } from "./config.js";

const hash = (x, y, seed = 193) => {
  let n = Math.imul(x ^ seed, 0x45d9f3b) ^ Math.imul(y + seed, 0x27d4eb2d);
  n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
};

export class World {
  constructor() {
    this.tiles = new Map();
    this.mined = new Set();
    this.buildings = [
      { id: "fuel", x: 8, name: "Fuel & O₂", color: "#51b4dc" },
      { id: "smelter", x: 18, name: "Mineral Smelter", color: "#f6a15c" },
      { id: "garage", x: 30, name: "Upgrade Garage", color: "#66e3bd" },
      { id: "depot", x: 42, name: "Supply Depot", color: "#be8cff" },
    ];
  }

  key(x, y) { return `${x},${y}`; }
  isMined(x, y) { return this.mined.has(this.key(x, y)); }

  tileAt(x, y) {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (tx < 0 || tx >= WORLD_WIDTH) return { type: "boundary" };
    if (ty < MIN_Y || ty > MAX_Y) return null;
    if (ty === 0) return null;
    if (this.isMined(tx, ty)) return null;
    const key = this.key(tx, ty);
    if (this.tiles.has(key)) return this.tiles.get(key);
    const tile = this.generate(tx, ty);
    this.tiles.set(key, tile);
    return tile;
  }

  generate(x, y) {
    const r = hash(x, y);
    if (y === 1) return { type: "dirt" };
    if (y >= 201 && y <= 400) {
      if (r < 0.025) return { type: "vent", name: "Hydrothermal Vent" };
      if (r < 0.055) return { type: "mineral", mineral: MINERALS[10] };
      if (r < 0.09) return { type: "mineral", mineral: MINERALS[11] };
      if (r < 0.12) return { type: "mineral", mineral: MINERALS[12] };
      if (r < 0.16) return { type: "mineral", mineral: MINERALS[9] };
      if (r < 0.3) return { type: "ocean" };
      return null;
    }
    if (y < 0) {
      if (y < -20 && r < 0.18) {
        if (r < 0.025) return { type: "mineral", mineral: MINERALS[13] };
        if (r < 0.045) return { type: "mineral", mineral: MINERALS[14] };
        return { type: "spaceRock" };
      }
      return null;
    }
    if (r < 0.018) return { type: "lava" };
    if (r < 0.042) return { type: "gas" };
    const available = MINERALS.filter(m => m.minY > 0 && m.minY <= y && y < 201);
    const mineralChance = available.length ? Math.min(0.18, 0.07 + y * 0.00045) : 0;
    if (r < mineralChance) {
      return { type: "mineral", mineral: available[Math.floor(hash(x, y, 42) * available.length)] };
    }
    if (y > 140 && r < 0.38) return { type: "obsidian" };
    if (r < Math.max(0.1, 0.33 - y * 0.0007)) return { type: "granite" };
    return { type: "dirt" };
  }

  mine(x, y) {
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    const tile = this.tileAt(tx, ty);
    if (!tile || tile.type === "boundary") return null;
    this.mined.add(this.key(tx, ty));
    return tile;
  }

  isSolid(x, y) {
    if (y < MIN_Y || y > MAX_Y) return true;
    const tile = this.tileAt(x, y);
    return Boolean(tile && tile.type !== "vent");
  }

  getBuildingAt(x) {
    if (Math.floor(x) === 30 && Math.abs(x - 30.5) < 1.5) return this.buildings.find(b => b.id === "garage");
    return this.buildings.find(b => Math.abs(x - (b.x + 0.5)) < 1.1) ?? null;
  }

  getTileInfo(type) { return TILE_INFO[type] ?? { color: "#533d30", hardness: 1 }; }
}

export const worldHash = hash;
