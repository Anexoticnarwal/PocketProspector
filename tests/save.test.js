import assert from "node:assert/strict";
import test from "node:test";
import { MAX_Y, MIN_Y } from "../src/config.js";
import { decodeSave } from "../src/save.js";

const legacySave = () => ({
  player: {
    x: 30.5,
    y: 0.55,
    cash: 150,
    fuel: 100,
    hull: 100,
    oxygen: 100,
    upgrades: {},
    inventory: [],
    items: {},
  },
  mined: ["4,8"],
});

test("legacy saves are normalized to the current schema", () => {
  const save = decodeSave(JSON.stringify(legacySave()));
  assert.equal(save.version, 2);
  assert.deepEqual(save.mined, ["4,8"]);
  assert.deepEqual(save.player.items, { fuel: 0, repair: 0, charge: 0, teleport: 0 });
});

test("rejects malformed or out-of-range saves instead of loading invalid state", () => {
  assert.throws(() => decodeSave("{"), SyntaxError);
  assert.throws(() => decodeSave(JSON.stringify({ version: 99 })), /Unsupported/);

  const invalid = legacySave();
  invalid.player.y = -1000;
  assert.throws(() => decodeSave(JSON.stringify(invalid)), /Invalid y/);

  const invalidTile = legacySave();
  invalidTile.mined = ["99,8"];
  assert.throws(() => decodeSave(JSON.stringify(invalidTile)), /outside the world/);
});

test("a missing save stays a new-game state", () => {
  assert.equal(decodeSave(null), null);
});

test("saves at the playable vertical limits remain loadable", () => {
  const top = legacySave();
  top.player.y = MIN_Y + 0.41;
  assert.doesNotThrow(() => decodeSave(JSON.stringify(top)));

  const bottom = legacySave();
  bottom.player.y = MAX_Y - 0.41;
  assert.doesNotThrow(() => decodeSave(JSON.stringify(bottom)));
});
