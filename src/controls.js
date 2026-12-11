export class Controls {
  constructor(root) {
    this.root = root;
    this.held = new Set();
    this.actions = [];
    this.pointerControls = new Map();
    this.controlPointers = new Map();
    this.hapticsEnabled = false;
    window.addEventListener("keydown", event => {
      const key = event.key.toLowerCase();
      if (["arrowup", "arrowdown", "arrowleft", "arrowright", " "].includes(key)) event.preventDefault();
      this.held.add(key);
    });
    window.addEventListener("keyup", event => this.held.delete(event.key.toLowerCase()));
    window.addEventListener("blur", () => this.clearPointers());
    root.querySelectorAll("[data-control]").forEach(button => {
      const control = button.dataset.control;
      button.setAttribute("aria-pressed", "false");
      const start = event => {
        event.preventDefault();
        button.setPointerCapture?.(event.pointerId);
        if (event.pointerType === "touch" && this.hapticsEnabled) navigator.vibrate?.(8);
        this.pointerControls.set(event.pointerId, { control, button });
        const pointers = this.controlPointers.get(control) ?? new Set();
        pointers.add(event.pointerId);
        this.controlPointers.set(control, pointers);
        this.held.add(control);
        button.classList.add("active");
        button.setAttribute("aria-pressed", "true");
      };
      const end = event => {
        event.preventDefault();
        const pointer = this.pointerControls.get(event.pointerId);
        if (!pointer) return;
        this.pointerControls.delete(event.pointerId);
        const pointers = this.controlPointers.get(pointer.control);
        pointers?.delete(event.pointerId);
        if (!pointers?.size) {
          this.controlPointers.delete(pointer.control);
          this.held.delete(pointer.control);
          pointer.button.classList.remove("active");
          pointer.button.setAttribute("aria-pressed", "false");
        }
      };
      button.addEventListener("pointerdown", start);
      button.addEventListener("pointerup", end);
      button.addEventListener("pointercancel", end);
      button.addEventListener("lostpointercapture", end);
    });
    root.querySelectorAll("[data-action]").forEach(button => button.addEventListener("click", () => this.actions.push(button.dataset.action)));
  }

  setHaptics(enabled) { this.hapticsEnabled = enabled; }

  clearPointers() {
    this.pointerControls.clear();
    this.controlPointers.clear();
    this.root.querySelectorAll("[data-control]").forEach(button => {
      button.classList.remove("active");
      button.setAttribute("aria-pressed", "false");
    });
    this.held.clear();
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
