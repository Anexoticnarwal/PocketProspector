import { MAX_Y, MIN_Y, PHYSICS, START, UPGRADES } from "./config.js";

export class Player {
  constructor(saved = null) {
    this.x = saved?.x ?? 30.5;
    this.y = saved?.y ?? 0.55;
    this.vx = 0;
    this.vy = 0;
    this.cash = saved?.cash ?? START.cash;
    this.fuel = saved?.fuel ?? START.fuel;
    this.hull = saved?.hull ?? START.hull;
    this.oxygen = saved?.oxygen ?? START.fuel;
    this.upgrades = { drill: 0, hull: 0, thruster: 0, tank: 0, cargo: 0, ...saved?.upgrades };
    this.inventory = saved?.inventory ?? [];
    this.items = { fuel: 0, repair: 0, charge: 0, teleport: 0, ...saved?.items };
    this.width = 0.72;
    this.height = 0.82;
    this.drillTimer = 0;
    this.drillTarget = null;
    this.blockedDrillTarget = null;
    this.invulnerable = 0;
    this.dead = false;
    this.maxHull = UPGRADES.hull.values[this.upgrades.hull];
    this.maxFuel = UPGRADES.tank.values[this.upgrades.tank];
    this.maxCargo = UPGRADES.cargo.values[this.upgrades.cargo];
    this.maxOxygen = this.maxFuel;
  }

  syncStats() {
    this.maxHull = UPGRADES.hull.values[this.upgrades.hull];
    this.maxFuel = UPGRADES.tank.values[this.upgrades.tank];
    this.maxCargo = UPGRADES.cargo.values[this.upgrades.cargo];
    this.maxOxygen = this.maxFuel;
  }

  serialize() {
    return { x: this.x, y: this.y, cash: this.cash, fuel: this.fuel, hull: this.hull, oxygen: this.oxygen, upgrades: this.upgrades, inventory: this.inventory, items: this.items };
  }
}

export function recoverPlayer(player) {
  player.cash = Math.floor(player.cash * 0.8);
  player.inventory = [];
  player.x = 30.5;
  player.y = 0.55;
  player.vx = 0;
  player.vy = 0;
  player.drillTimer = 0;
  player.drillTarget = null;
  player.blockedDrillTarget = null;
  player.hull = Math.max(30, Math.ceil(player.maxHull * 0.6));
  player.fuel = Math.max(30, Math.ceil(player.maxFuel * 0.6));
  player.oxygen = player.maxOxygen;
  player.dead = false;
  player.invulnerable = 2;
}

export function updatePlayer(player, world, input, dt, hooks = {}) {
  if (player.dead) return;
  const inWater = player.y > 200;
  const inSpace = player.y < -20;
  const gravity = inWater ? PHYSICS.waterGravity : inSpace ? 20 : PHYSICS.gravity;
  const thrust = 390 + player.upgrades.thruster * 95;
  const burn = PHYSICS.fuelBurn[player.upgrades.tank];
  player.invulnerable = Math.max(0, player.invulnerable - dt);

  player.vy += gravity * dt;
  const moveX = Number(input.right) - Number(input.left);
  if (moveX) {
    const grounded = world.isSolid(player.x, player.y + player.height / 2 + 0.06);
    if (grounded || inWater || player.upgrades.thruster > 0) {
      player.vx += moveX * (grounded ? 180 : 115) * dt;
    }
  }
  if (input.up && player.upgrades.thruster > 0) {
    player.vy -= thrust * (inWater && player.upgrades.thruster >= 3 ? 1.8 : 1) * dt;
    player.fuel -= burn * 1.7 * dt;
  }
  if (input.left || input.right) player.fuel -= burn * 0.16 * dt;
  player.fuel -= burn * 0.08 * dt;
  player.vx *= Math.pow(inWater ? 0.82 : inSpace ? 0.995 : 0.91, dt * 60);
  player.vy *= Math.pow(inWater ? 0.94 : inSpace ? 0.995 : 0.99, dt * 60);
  player.vx = Math.max(-3.2, Math.min(3.2, player.vx));
  player.vy = Math.max(-4.2, Math.min(4.2, player.vy));

  moveAxis(player, world, player.vx * dt, 0, hooks);
  moveAxis(player, world, 0, player.vy * dt, hooks);
  if (player.y < -20 && player.upgrades.thruster < 2) {
    player.y = -19.5;
    player.vy = Math.max(0, player.vy);
    if (!player.spaceAccessWarned) {
      hooks.toast?.("Thruster Tier 2 required for space");
      player.spaceAccessWarned = true;
    }
  } else if (player.y > -18.5 || player.upgrades.thruster >= 2) {
    player.spaceAccessWarned = false;
  }
  player.x = Math.max(0.4, Math.min(59.6, player.x));
  if (input.down && !input.up) {
    tryDrill(player, world, { ...input, down: true }, dt, hooks);
  } else if (moveX && (input.drillLeft || input.drillRight)) {
    tryDrill(player, world, input, dt, hooks);
  } else {
    player.drillTimer = 0;
    player.drillTarget = null;
    player.blockedDrillTarget = null;
  }
  player.fuel = Math.max(0, Math.min(player.maxFuel, player.fuel));

  const pressureSafe = player.upgrades.hull >= 3;
  if (inWater && !pressureSafe) player.hull -= (0.28 + (player.y - 200) * 0.003) * dt;
  if (inSpace && player.upgrades.tank < 2) player.oxygen -= 0.35 * dt;
  else player.oxygen = Math.min(player.maxOxygen, player.oxygen + 0.08 * dt);
  if (inSpace && player.upgrades.hull < 2) player.hull -= 0.3 * dt;
  if (player.oxygen <= 0) player.hull -= 4 * dt;
  if (player.hull <= 0 || (player.fuel <= 0 && player.items.fuel <= 0)) hooks.fail?.();
}

function moveAxis(player, world, dx, dy, hooks) {
  const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.15));
  for (let i = 0; i < steps; i++) {
    const nx = player.x + dx / steps;
    const ny = player.y + dy / steps;
    const samples = [
      [nx - player.width / 2, ny - player.height / 2],
      [nx + player.width / 2, ny - player.height / 2],
      [nx - player.width / 2, ny + player.height / 2],
      [nx + player.width / 2, ny + player.height / 2],
    ];
    const collides = samples.some(([x, y]) => world.isSolid(x, y));
    if (collides) {
      if (dy > 0 && Math.abs(player.vy) > 2.8 && player.invulnerable <= 0) {
        const damage = Math.max(0, Math.abs(player.vy) - 2.2) * 1.8;
        player.hull -= damage;
        player.invulnerable = 0.45;
        hooks.damage?.(damage);
      }
      if (dx) player.vx = 0;
      if (dy) player.vy = 0;
      break;
    }
    player.x = nx;
    player.y = ny;
  }
}

function tryDrill(player, world, input, dt, hooks) {
  const horizontal = input.drillLeft || input.drillRight;
  const grounded = world.isSolid(player.x, player.y + player.height / 2 + 0.06);
  if (horizontal && !grounded && !input.down) {
    player.drillTimer = 0;
    player.drillTarget = null;
    player.blockedDrillTarget = null;
    return;
  }
  let x = Math.floor(player.x);
  let y = Math.floor(player.y + player.height / 2 + 0.12);
  if (input.drillLeft && grounded) x = Math.floor(player.x - 0.8);
  if (input.drillRight && grounded) x = Math.floor(player.x + 0.8);
  if (!input.down && !input.drillLeft && !input.drillRight) return;
  if (y === 0 || y < MIN_Y || y > MAX_Y) {
    player.drillTimer = 0;
    player.drillTarget = null;
    player.blockedDrillTarget = null;
    return;
  }
  const tile = world.tileAt(x, y);
  if (!tile || tile.type === "boundary" || tile.type === "vent") {
    player.drillTimer = 0;
    player.drillTarget = null;
    player.blockedDrillTarget = null;
    return;
  }
  const required = tile.type === "mineral" ? tile.mineral.tier : tile.type === "granite" ? 1 : tile.type === "obsidian" ? 2 : tile.type === "ocean" ? 3 : tile.type === "spaceRock" ? 4 : 0;
  if (required > player.upgrades.drill) {
    const target = `${x},${y}`;
    if (player.blockedDrillTarget !== target) hooks.toast?.(`Drill tier ${required} required`);
    player.blockedDrillTarget = target;
    player.drillTarget = null;
    player.drillTimer = 0;
    return;
  }
  player.blockedDrillTarget = null;
  const target = `${x},${y}`;
  if (player.drillTarget !== target) {
    player.drillTarget = target;
    player.drillTimer = 0;
  }
  player.drillTimer += dt;
  const hardness = tile.type === "lava" ? 1 : world.getTileInfo(tile.type).hardness;
  const interval = PHYSICS.drillSeconds[player.upgrades.drill] * hardness;
  if (player.drillTimer < interval) return;
  player.drillTimer = 0;
  player.drillTarget = null;
  if (tile.type === "lava") {
    if (player.invulnerable <= 0) {
      player.hull -= 28;
      player.invulnerable = 0.65;
      hooks.damage?.(28);
      hooks.shake?.(8);
      hooks.audio?.play("explosion");
    }
  }
  if (tile.type === "gas") {
    if (player.invulnerable <= 0) {
      player.hull -= 12;
      player.invulnerable = 0.65;
      hooks.damage?.(12);
      hooks.shake?.(4);
      hooks.audio?.play("explosion");
    }
    hooks.toast?.("Gas pocket ignited!");
  }
  if (tile.type === "mineral") {
    if (player.inventory.length >= player.maxCargo) {
      hooks.toast?.("CARGO FULL");
      return;
    }
    player.inventory.push(tile.mineral.id);
    hooks.audio?.play("pickup");
    hooks.float?.(`+${tile.mineral.name}`, player.x, player.y);
  } else {
    hooks.audio?.play(tile.type === "spaceRock" ? "plasma" : "drill");
  }
  const mined = world.mine(x, y);
  if (mined) hooks.mine?.(mined, x, y);
}

export function useItem(player, world, hooks = {}, selectedId = "fuel") {
  const available = player.items;
  if (selectedId === "teleport" && available.teleport > 0) {
    available.teleport--;
    player.x = 30.5; player.y = 0.55; player.vx = 0; player.vy = 0;
    player.drillTimer = 0;
    player.drillTarget = null;
    hooks.toast?.("Emergency teleport complete");
    return true;
  }
  if (selectedId === "repair" && available.repair > 0 && player.hull < player.maxHull) {
    available.repair--;
    player.hull = Math.min(player.maxHull, player.hull + player.maxHull * 0.5);
    hooks.toast?.("Hull restored");
    return true;
  }
  if (selectedId === "fuel" && available.fuel > 0 && player.fuel < player.maxFuel) {
    available.fuel--;
    player.fuel = Math.min(player.maxFuel, player.fuel + player.maxFuel * 0.5);
    hooks.toast?.("Fuel cell used");
    return true;
  }
  if (selectedId === "charge" && available.charge > 0) {
    available.charge--;
    const cx = Math.floor(player.x);
    const cy = Math.floor(player.y + player.height / 2 + 0.2);
    for (let y = cy - 1; y <= cy + 1; y++) for (let x = cx - 1; x <= cx + 1; x++) {
      const tile = world.tileAt(x, y);
      if (tile?.type === "mineral" && player.inventory.length < player.maxCargo) player.inventory.push(tile.mineral.id);
      if (tile && tile.type !== "lava" && tile.type !== "vent") {
        const mined = world.mine(x, y);
        if (mined) hooks.mine?.(mined, x, y);
      }
    }
    hooks.shake?.(5);
    hooks.audio?.play("explosion");
    hooks.toast?.("Seismic charge detonated");
    return true;
  }
  hooks.toast?.(available[selectedId] > 0 ? "This item cannot be used right now" : "No selected items in inventory");
  return false;
}
