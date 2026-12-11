import assert from "node:assert/strict";
import test from "node:test";
import { Controls } from "../src/controls.js";

class FakeButton {
  constructor(control) {
    this.dataset = { control };
    this.listeners = new Map();
    this.attributes = new Map();
    this.classes = new Set();
    this.classList = {
      add: name => this.classes.add(name),
      remove: name => this.classes.delete(name),
    };
  }

  addEventListener(type, listener) { this.listeners.set(type, listener); }
  setAttribute(name, value) { this.attributes.set(name, value); }
  setPointerCapture() {}
  dispatch(type, pointerId) {
    this.listeners.get(type)?.({ pointerId, preventDefault() {} });
  }
}

test("touch holds survive one pointer releasing before another", () => {
  const button = new FakeButton("left");
  const root = { querySelectorAll: selector => selector === "[data-control]" ? [button] : [] };
  const windowListeners = new Map();
  globalThis.window = { addEventListener: (type, listener) => windowListeners.set(type, listener) };
  const controls = new Controls(root);

  button.dispatch("pointerdown", 1);
  button.dispatch("pointerdown", 2);
  button.dispatch("pointerup", 1);
  assert.equal(controls.getState().left, true);

  button.dispatch("pointerup", 2);
  assert.equal(controls.getState().left, false);

  button.dispatch("pointerdown", 3);
  windowListeners.get("blur")();
  assert.equal(controls.getState().left, false);
  assert.equal(button.attributes.get("aria-pressed"), "false");
});

test("cancelled touch input releases its control", () => {
  const button = new FakeButton("down");
  const root = { querySelectorAll: selector => selector === "[data-control]" ? [button] : [] };
  globalThis.window = { addEventListener() {} };
  const controls = new Controls(root);

  button.dispatch("pointerdown", 7);
  button.dispatch("pointercancel", 7);

  assert.equal(controls.getState().down, false);
  assert.equal(button.attributes.get("aria-pressed"), "false");
});
