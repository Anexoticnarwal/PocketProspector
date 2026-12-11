import assert from "node:assert/strict";
import test from "node:test";
import { MAX_Y, MIN_Y } from "../src/config.js";
import { Player, recoverPlayer, updatePlayer } from "../src/player.js";
import { World } from "../src/world.js";

test("world bounds collide above space and below the trench", () => {
  const world = new World();
  assert.equal(world.isSolid(30, MIN_Y - 0.01), true);
  assert.equal(world.isSolid(30, MAX_Y + 0.01), true);
});

test("the player cannot fly or fall beyond vertical world limits", () => {
  const world = new World();
  const astronaut = new Player({
    x: 30.5,
    y: MIN_Y + 1,
    fuel: 100,
    hull: 600,
    upgrades: { drill: 5, hull: 5, thruster: 5, tank: 0, cargo: 0 },
  });
  for (let i = 0; i < 240; i++) updatePlayer(astronaut, world, { up: true }, 1 / 60);
  assert.ok(astronaut.y >= MIN_Y + astronaut.height / 2 - 0.01);

  const diver = new Player({
    x: 30.5,
    y: MAX_Y - 1,
    fuel: 100,
    hull: 390,
    upgrades: { drill: 3, hull: 3, thruster: 3, tank: 0, cargo: 0 },
  });
  for (let i = 0; i < 600; i++) updatePlayer(diver, world, {}, 1 / 60);
  assert.ok(diver.y <= MAX_Y - diver.height / 2 + 0.01);
});

test("space access warning is shown once during repeated denied attempts", () => {
  const player = new Player({
    x: 30.5,
    y: -19.99,
    fuel: 100,
    hull: 100,
    upgrades: { drill: 0, hull: 0, thruster: 1, tank: 0, cargo: 0 },
  });
  const messages = [];
  const hooks = { toast: message => messages.push(message) };
  const world = new World();
  for (let i = 0; i < 180; i++) updatePlayer(player, world, { up: true }, 1 / 60, hooks);
  assert.equal(messages.filter(message => message.includes("Thruster Tier 2")).length, 1);
});

test("an under-tier drill warning is not repeated every frame", () => {
  const player = new Player({ x: 30.5, y: 9.55, upgrades: { drill: 0 } });
  const world = {
    isSolid: (_x, y) => y > 10,
    tileAt: () => ({ type: "granite" }),
    getTileInfo: () => ({ hardness: 2 }),
  };
  const messages = [];
  const hooks = { toast: message => messages.push(message) };
  for (let i = 0; i < 60; i++) updatePlayer(player, world, { down: true }, 1 / 60, hooks);
  assert.equal(messages.filter(message => message.includes("Drill tier 1")).length, 1);
});

test("drill upgrades and material hardness both affect mining time", () => {
  const mine = (type, tier, ticks) => {
    let mined = false;
    const tile = { type };
    const world = {
      isSolid: (_x, y) => y > 10,
      tileAt: () => mined ? null : tile,
      mine: () => { mined = true; return tile; },
      getTileInfo: tileType => ({ hardness: tileType === "granite" ? 2 : 1 }),
    };
    const player = new Player({
      x: 30.5,
      y: 9.55,
      upgrades: { drill: tier },
    });
    for (let i = 0; i < ticks; i++) updatePlayer(player, world, { down: true }, 1 / 60);
    return mined;
  };

  assert.equal(mine("dirt", 0, 40), false);
  assert.equal(mine("dirt", 2, 40), true);
  assert.equal(mine("granite", 1, 50), false);
  assert.equal(mine("granite", 1, 80), true);
});

test("rescue restores a playable surface state and applies recovery costs", () => {
  const player = new Player({
    x: 12,
    y: 240,
    cash: 1000,
    fuel: 0,
    hull: 0,
    upgrades: { drill: 1, hull: 1, thruster: 1, tank: 1, cargo: 1 },
    inventory: ["coal"],
    items: { fuel: 0, repair: 0, charge: 0, teleport: 0 },
  });
  player.dead = true;
  recoverPlayer(player);

  assert.equal(player.dead, false);
  assert.equal(player.x, 30.5);
  assert.equal(player.y, 0.55);
  assert.equal(player.cash, 800);
  assert.deepEqual(player.inventory, []);
  assert.equal(player.fuel, Math.ceil(player.maxFuel * 0.6));
  assert.equal(player.hull, Math.ceil(player.maxHull * 0.6));
  assert.equal(player.invulnerable, 2);
});
