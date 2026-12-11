export class Controls {
  constructor(root) {
    this.root = root;
    this.held = new Set();
    this.actions = [];
    window.addEventListener("keydown", event => {
      const key = event.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
      this.held.add(key);
    });
    window.addEventListener("keyup", event => this.held.delete(event.key.toLowerCase()));
    window.addEventListener("blur", () => this.held.clear());
    root.querySelectorAll("[data-control]").forEach(button => {
      const control = button.dataset.control;
      const start = event => { event.preventDefault(); this.held.add(control); button.classList.add("active"); };
      const end = event => { event.preventDefault(); this.held.delete(control); button.classList.remove("active"); };
      button.addEventListener("pointerdown", start);
      button.addEventListener("pointerup", end);
      button.addEventListener("pointercancel", end);
      button.addEventListener("pointerleave", end);
    });
    root.querySelectorAll("[data-action]").forEach(button => button.addEventListener("click", () => this.actions.push(button.dataset.action)));
  }

  pressed(...keys) { return keys.some(key => this.held.has(key)); }
  getState() {
    return {
      left: this.pressed("a", "arrowleft", "left"),
      right: this.pressed("d", "arrowright", "right"),
      up: this.pressed("w", "arrowup", "up", "thrust"),
      down: this.pressed("s", "arrowdown", "down"),
      drillLeft: this.pressed("a", "arrowleft", "left"),
      drillRight: this.pressed("d", "arrowright", "right"),
    };
  }
  takeActions() { const actions = this.actions; this.actions = []; return actions; }
}
