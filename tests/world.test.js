import assert from "node:assert/strict";
import test from "node:test";
import { MAX_Y, MIN_Y } from "../src/config.js";
import { Player, updatePlayer } from "../src/player.js";
import { World } from "../src/world.js";

test("starter depth generates minerals the basic drill can collect", () => {
  const world = new World();
  let mineral = null;

  for (let y = 4; y < 31 && !mineral; y++) {
    for (let x = 0; x < 60; x++) {
      const tile = world.tileAt(x, y);
      if (tile?.type === "mineral") {
        mineral = tile.mineral;
        break;
      }
    }
  }

  assert.ok(mineral);
  assert.equal(mineral.tier, 0);
});

test("space depth generates mineable rocks and rare minerals", () => {
  const world = new World();
  let foundRock = false;
  let foundMineral = false;

  for (let y = -21; y >= MIN_Y && (!foundRock || !foundMineral); y--) {
    for (let x = 0; x < 60; x++) {
      const tile = world.tileAt(x, y);
      foundRock ||= tile?.type === "spaceRock";
      foundMineral ||= tile?.type === "mineral";
    }
  }

  assert.equal(foundRock, true);
  assert.equal(foundMineral, true);
  assert.equal(world.tileAt(30, MAX_Y + 1), null);
});

test("the upgraded pod can drill space rocks below it", () => {
  const world = new World();
  let target = null;
  for (let y = -21; y >= MIN_Y && !target; y--) {
    for (let x = 0; x < 60; x++) {
      if (world.tileAt(x, y)?.type === "spaceRock") {
        target = { x, y };
        break;
      }
    }
  }
  assert.ok(target);

  const player = new Player({
    x: target.x + 0.5,
    y: target.y - 0.5,
    upgrades: { drill: 5, thruster: 2 },
  });
  player.drillTimer = 1;
  updatePlayer(player, world, { down: true }, 1 / 60);

  assert.equal(world.isMined(target.x, target.y), true);
});

test("the starter pod can engage its jets without an upgrade", () => {
  const world = new World();
  const player = new Player();
  const startingFuel = player.fuel;

  updatePlayer(player, world, { up: true }, 0.1);

  assert.ok(player.vy < 0);
  assert.ok(player.fuel < startingFuel);
});

test("the starter pod can drill the block to its left", () => {
  const world = new World();
  const player = new Player({ x: 30.5, y: 0.6 });
  player.drillTimer = 1;

  updatePlayer(player, world, { left: true, drillLeft: true }, 1 / 60);

  assert.equal(world.isMined(29, 1), true);
});
