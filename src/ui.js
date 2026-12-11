import { CONSUMABLES, MINERALS, UPGRADES, UPGRADE_COSTS } from "./config.js";

export class UI {
  constructor() {
    this.overlay = document.querySelector("#overlay");
    this.title = document.querySelector("#modal-title");
    this.content = document.querySelector("#modal-content");
    this.toastElement = document.querySelector("#toast");
    this.toastTimer = null;
    this.modalAction = null;
    this.closeAction = null;
    this.returnFocus = null;
    this.lastTouch = 0;
    this.overlay.addEventListener("touchstart", event => {
      const button = event.target.closest("button[data-action], #close-modal");
      if (!button || button.disabled) return;
      event.preventDefault();
      this.lastTouch = Date.now();
      this.handleAction(button.dataset.action ?? "dismiss");
    }, { passive: false });
    this.overlay.addEventListener("click", event => {
      const button = event.target.closest("button[data-action], #close-modal");
      if (!button || button.disabled) return;
      if (Date.now() - this.lastTouch < 500) { event.preventDefault(); return; }
      this.handleAction(button.dataset.action ?? "dismiss");
    });
    document.addEventListener("keydown", event => {
      if (this.overlay.classList.contains("hidden")) return;
      if (event.key === "Escape" && !document.querySelector("#close-modal").classList.contains("hidden")) {
        event.preventDefault();
        this.close();
        return;
      }
      if (event.key !== "Tab") return;
      const buttons = [...this.overlay.querySelectorAll("button:not(:disabled):not(.hidden)")];
      if (!buttons.length) return;
      const first = buttons[0];
      const last = buttons[buttons.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    });
  }

  toast(message) {
    this.toastElement.textContent = message;
    this.toastElement.classList.add("visible");
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastElement.classList.remove("visible"), 1800);
  }

  show(title, html, handler = null, onClose = null) {
    if (this.overlay.classList.contains("hidden")) this.returnFocus = document.activeElement;
    this.title.textContent = title;
    this.content.innerHTML = html;
    this.modalAction = handler;
    this.closeAction = onClose;
    this.overlay.classList.remove("hidden");
    document.querySelector("#close-modal").classList.toggle("hidden", title === "A new frontier awaits" || title === "Pod lost");
    const focusTarget = this.overlay.querySelector("button:not(:disabled):not(.hidden)");
    (focusTarget ?? document.querySelector("#close-modal")).focus({ preventScroll: true });
  }

  close({ notify = true } = {}) {
    const closeAction = this.closeAction;
    this.overlay.classList.add("hidden");
    this.modalAction = null;
    this.closeAction = null;
    if (notify) closeAction?.();
    if (this.returnFocus?.isConnected) this.returnFocus.focus({ preventScroll: true });
    this.returnFocus = null;
  }

  handleAction(action) {
    if (action === "dismiss") { this.close(); return; }
    this.modalAction?.(action);
  }

  update(player) {
    const set = (id, value) => {
      const element = document.getElementById(id);
      if (element.textContent !== String(value)) element.textContent = value;
    };
    const meter = (id, value, max) => {
      const element = document.getElementById(id);
      const width = `${Math.max(0, Math.min(100, value / max * 100))}%`;
      if (element.style.width !== width) element.style.width = width;
    };
    set("cash", `$${Math.floor(player.cash)}`);
    set("depth", player.y < 0 ? `${Math.round(-player.y)}m ALT` : player.y < 1 ? "BASE" : `${Math.floor(player.y)}m`);
    set("cargo", `${player.inventory.length} / ${player.maxCargo}`);
    set("fuel-value", Math.ceil(player.fuel));
    set("hull-value", Math.ceil(player.hull));
    const underwater = player.y > 200;
    const pressure = Math.max(0, Math.min(100, (player.y - 200) / 2));
    set("environment-value", Math.ceil(underwater ? pressure : player.oxygen));
    meter("fuel-bar", player.fuel, player.maxFuel);
    meter("hull-bar", player.hull, player.maxHull);
    meter("environment-bar", underwater ? pressure : player.oxygen, underwater ? 100 : player.maxOxygen);
    document.querySelector("#environment-bar").classList.toggle("pressurized", underwater);
    const environmentLabel = document.querySelector("#environment-label");
    const label = underwater ? "PRESS" : "O₂";
    if (environmentLabel.textContent !== label) environmentLabel.textContent = label;
    const opacity = player.y < -20 || underwater ? "1" : ".6";
    const environmentRow = document.querySelector("#environment-row");
    if (environmentRow.style.opacity !== opacity) environmentRow.style.opacity = opacity;
  }

  settings(preferences, callbacks) {
    const haptics = preferences.haptics ? "On" : "Off";
    const handed = preferences.leftHanded ? "Left-handed" : "Right-handed";
    this.show("Controls & accessibility", `<p class="modal-copy">Adjust the touch controls for your device and play style.</p><div class="shop-list"><div class="setting-row"><span>Touch vibration (if supported)</span><button class="setting-toggle" aria-pressed="${preferences.haptics}" data-action="toggle-haptics">${haptics}</button></div><div class="setting-row"><span>Touch layout</span><button class="setting-toggle" aria-pressed="${preferences.leftHanded}" data-action="toggle-layout">${handed}</button></div></div>`, action => {
      if (action === "toggle-haptics") callbacks.toggleHaptics();
      if (action === "toggle-layout") callbacks.toggleLayout();
      if (action === "toggle-haptics" || action === "toggle-layout") this.settings(preferences, callbacks);
    }, callbacks.resume);
  }

  menu(onStart, onReset, saved, saveProblem = false) {
    const status = saveProblem
      ? "The saved expedition could not be loaded. Reset it to start a fresh run."
      : saved ? "A saved expedition is ready to continue." : "Your pod is fueled and ready.";
    const start = saveProblem ? "" : `<button class="game-button primary" data-action="start">${saved ? "Continue" : "Start Prospecting"}</button>`;
    this.show("A new frontier awaits", `<p class="modal-copy">Drill through the crust, dive into the abyss, and prospect the stars. Upgrade your pod, sell what you find, and make it back to base.</p><p class="modal-copy">${status} <strong>WASD / arrows</strong> move and drill; <strong>Space</strong> thrusts. Touch controls work on phones.</p><div class="menu-actions">${start}<button class="game-button" data-action="reset">Reset Save</button></div>`, action => {
      if (action === "start") { this.close({ notify: false }); onStart(); }
      if (action === "reset") {
        if (onReset() === false) return;
        this.close({ notify: false });
        this.toast("Save reset");
        this.menu(onStart, onReset, false);
      }
    });
  }

  pause(onResume, onReset) {
    this.show("Expedition paused", `<p class="modal-copy">Your progress is automatically saved. Take a breather, or start a fresh run.</p><div class="menu-actions"><button class="game-button primary" data-action="resume">Resume</button><button class="game-button danger" data-action="reset">Reset Save</button></div>`, action => {
      if (action === "resume") { this.close({ notify: false }); onResume(); }
      if (action === "reset") {
        const afterReset = onReset();
        if (afterReset === false) return;
        this.close({ notify: false });
        if (typeof afterReset === "function") afterReset();
      }
    }, onResume);
  }

  shop(type, player, callbacks) {
    let rows = "";
    if (type === "garage") {
      rows = Object.entries(UPGRADES).map(([id, upgrade]) => {
        const tier = player.upgrades[id];
        const cost = UPGRADE_COSTS[tier];
        const value = upgrade.values[tier];
        const next = upgrade.values[tier + 1];
        const currentText = typeof value === "number" ? value : value;
        const nextText = typeof next === "number" ? next : next;
        const detail = tier === 5 ? "MAX TIER" : `Tier ${tier} → ${tier + 1}: ${currentText} → ${nextText}`;
        return `<button class="shop-button" data-action="upgrade:${id}" ${tier >= 5 || player.cash < cost ? "disabled" : ""}><span><b>${upgrade.label}</b><small>${upgrade.detail} ${detail}</small></span><strong>${tier >= 5 ? "MAX" : `$${cost}`}</strong></button>`;
      }).join("");
      this.show("Upgrade Garage", `<p class="modal-copy">Tune your pod for deeper and farther expeditions.</p><div class="shop-list">${rows}</div>`, action => {
        if (!action.startsWith("upgrade:")) return;
        const id = action.slice(8);
        const result = callbacks.upgrade(id);
        if (result) this.shop(type, player, callbacks);
        else this.toast("Not enough credits or already maxed");
      }, callbacks.resume);
    } else if (type === "depot") {
      rows = CONSUMABLES.map(item => `<button class="shop-button" data-action="buy:${item.id}" ${player.cash < item.price ? "disabled" : ""}><span><b>${item.name}</b><small>${item.detail} Owned: ${player.items[item.id] ?? 0}</small></span><strong>$${item.price}</strong></button>`).join("");
      this.show("Supply Depot", `<p class="modal-copy">Pack supplies before heading back underground.</p><div class="shop-list">${rows}</div>`, action => {
        if (!action.startsWith("buy:")) return;
        const result = callbacks.buy(action.slice(4));
        if (result) this.shop(type, player, callbacks);
        else this.toast("Not enough credits");
      }, callbacks.resume);
    } else if (type === "smelter") {
      const total = player.inventory.reduce((sum, id) => sum + (MINERALS.find(m => m.id === id)?.price ?? 0), 0);
      this.show("Mineral Smelter", `<p class="modal-copy">Convert your unsold cargo into credits. Cargo value: <strong>$${total}</strong></p><div class="inventory">${player.inventory.length ? player.inventory.map(id => MINERALS.find(m => m.id === id)?.name ?? id).join(" · ") : "Your cargo bay is empty."}</div><div class="menu-actions"><button class="game-button primary" data-action="sell" ${total ? "" : "disabled"}>Sell All — $${total}</button><button class="game-button" data-action="close">Leave</button></div>`, action => {
        if (action === "sell") callbacks.sell();
        this.close();
      }, callbacks.resume);
    } else {
      this.show("Fuel & O₂ Station", `<p class="modal-copy">Refuel and replenish life support for the next expedition.</p><div class="menu-actions"><button class="game-button primary" data-action="refuel">Refuel — $${Math.ceil((player.maxFuel - player.fuel) * 0.4)}</button><button class="game-button primary" data-action="repair">Repair hull — $${Math.ceil((player.maxHull - player.hull) * 0.6)}</button></div>`, action => {
        if (action === "refuel") callbacks.refuel();
        if (action === "repair") callbacks.repair();
        this.close();
      }, callbacks.resume);
    }
  }

  fail(onRescue) {
    this.show("Pod lost", `<p class="modal-copy">A rescue crew has located your pod. Unsold cargo is lost and the recovery operation costs 20% of your credits. Your expedition can continue.</p><div class="menu-actions"><button class="game-button primary" data-action="rescue">Recover to Surface Base</button></div>`, action => {
      if (action === "rescue") { this.close(); onRescue(); }
    });
  }
}
