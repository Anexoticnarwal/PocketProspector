import { CONSUMABLES, MINERALS, UPGRADES, UPGRADE_COSTS } from "./config.js";

export class UI {
  constructor() {
    this.overlay = document.querySelector("#overlay");
    this.title = document.querySelector("#modal-title");
    this.content = document.querySelector("#modal-content");
    this.toastElement = document.querySelector("#toast");
    this.toastTimer = null;
    this.modalAction = null;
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
  }

  toast(message) {
    this.toastElement.textContent = message;
    this.toastElement.classList.add("visible");
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastElement.classList.remove("visible"), 1800);
  }

  show(title, html, handler = null) {
    this.title.textContent = title;
    this.content.innerHTML = html;
    this.modalAction = handler;
    this.overlay.classList.remove("hidden");
    document.querySelector("#close-modal").classList.toggle("hidden", title === "A new frontier awaits" || title === "Pod lost");
  }

  close() {
    this.overlay.classList.add("hidden");
    this.modalAction = null;
  }

  handleAction(action) {
    if (action === "dismiss") { this.close(); return; }
    this.modalAction?.(action);
  }

  update(player) {
    const set = (id, value) => { document.getElementById(id).textContent = value; };
    const meter = (id, value, max) => { document.getElementById(id).style.width = `${Math.max(0, Math.min(100, value / max * 100))}%`; };
    set("cash", `$${Math.floor(player.cash)}`);
    set("depth", player.y < 0 ? `${Math.round(-player.y)}m ALT` : player.y < 1 ? "BASE" : `${Math.floor(player.y)}m`);
    set("cargo", `${player.inventory.length} / ${player.maxCargo}`);
    set("fuel-value", Math.ceil(player.fuel));
    set("hull-value", Math.ceil(player.hull));
    set("environment-value", Math.ceil(player.oxygen));
    meter("fuel-bar", player.fuel, player.maxFuel);
    meter("hull-bar", player.hull, player.maxHull);
    meter("environment-bar", player.oxygen, player.maxOxygen);
    const underwater = player.y > 200;
    document.querySelector("#environment-label").textContent = player.y < -20 ? "RAD" : underwater ? "PRESS" : "O₂";
    document.querySelector("#environment-row").style.opacity = player.y < -20 || underwater ? "1" : ".6";
  }

  menu(onStart, onReset, saved) {
    this.show("A new frontier awaits", `<p class="modal-copy">Drill through the crust, dive into the abyss, and prospect the stars. Upgrade your pod, sell what you find, and make it back to base.</p><p class="modal-copy">${saved ? "A saved expedition is ready to continue." : "Your pod is fueled and ready."} <strong>Up</strong> engages jets, <strong>Down</strong> drills, <strong>Left</strong> drills sideways, and <strong>Right</strong> steers. Open <strong>Inventory</strong> to view materials and use supplies. Touch controls work on phones.</p><div class="menu-actions"><button class="game-button primary" data-action="start">${saved ? "Continue" : "Start Prospecting"}</button><button class="game-button" data-action="reset">Reset Save</button></div>`, action => {
      if (action === "start") { this.close(); onStart(); }
      if (action === "reset") { onReset(); this.toast("Save reset"); this.close(); this.menu(onStart, onReset, false); }
    });
  }

  pause(onResume, onReset) {
    this.show("Expedition paused", `<p class="modal-copy">Your progress is automatically saved. Take a breather, or start a fresh run.</p><div class="menu-actions"><button class="game-button primary" data-action="resume">Resume</button><button class="game-button danger" data-action="reset">Reset Save</button></div>`, action => {
      if (action === "resume") { this.close(); onResume(); }
      if (action === "reset") { onReset(); this.close(); }
    });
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
      });
    } else if (type === "depot") {
      rows = CONSUMABLES.map(item => `<button class="shop-button" data-action="buy:${item.id}" ${player.cash < item.price ? "disabled" : ""}><span><b>${item.name}</b><small>${item.detail} Owned: ${player.items[item.id] ?? 0}</small></span><strong>$${item.price}</strong></button>`).join("");
      this.show("Supply Depot", `<p class="modal-copy">Pack supplies before heading back underground.</p><div class="shop-list">${rows}</div>`, action => {
        if (!action.startsWith("buy:")) return;
        const result = callbacks.buy(action.slice(4));
        if (result) this.shop(type, player, callbacks);
        else this.toast("Not enough credits");
      });
    } else if (type === "smelter") {
      const total = player.inventory.reduce((sum, id) => sum + (MINERALS.find(m => m.id === id)?.price ?? 0), 0);
      this.show("Mineral Smelter", `<p class="modal-copy">Convert your unsold cargo into credits. Cargo value: <strong>$${total}</strong></p><div class="inventory">${player.inventory.length ? player.inventory.map(id => MINERALS.find(m => m.id === id)?.name ?? id).join(" · ") : "Your cargo bay is empty."}</div><div class="menu-actions"><button class="game-button primary" data-action="sell" ${total ? "" : "disabled"}>Sell All — $${total}</button><button class="game-button" data-action="close">Leave</button></div>`, action => {
        if (action === "sell") callbacks.sell();
        this.close();
      });
    } else {
      this.show("Fuel & O₂ Station", `<p class="modal-copy">Refuel and replenish life support for the next expedition.</p><div class="menu-actions"><button class="game-button primary" data-action="refuel">Refuel — $${Math.ceil((player.maxFuel - player.fuel) * 0.4)}</button><button class="game-button primary" data-action="repair">Repair hull — $${Math.ceil((player.maxHull - player.hull) * 0.6)}</button></div>`, action => {
        if (action === "refuel") callbacks.refuel();
        if (action === "repair") callbacks.repair();
        this.close();
      });
    }
  }

  inventory(player, onUse) {
    const materialCounts = player.inventory.reduce((counts, id) => {
      counts.set(id, (counts.get(id) ?? 0) + 1);
      return counts;
    }, new Map());
    const materials = materialCounts.size
      ? [...materialCounts].map(([id, count]) => {
        const mineral = MINERALS.find(item => item.id === id);
        return `${mineral?.name ?? id} ×${count}`;
      }).join(" · ")
      : "No materials collected yet.";
    const usable = CONSUMABLES.filter(item => (player.items[item.id] ?? 0) > 0).map(item =>
      `<button class="game-button" data-action="inventory-use:${item.id}">Use ${item.name} (${player.items[item.id]})</button>`
    ).join("");
    this.show("Inventory", `<p class="modal-copy">Materials: <strong>${player.inventory.length} / ${player.maxCargo}</strong></p><div class="inventory">${materials}</div><p class="modal-copy">Supplies</p><div class="menu-actions">${usable || '<span class="inventory">No supplies carried.</span>'}</div><div class="menu-actions"><button class="game-button" data-action="close">Close</button></div>`, action => {
      if (action === "close") { this.close(); return; }
      if (action.startsWith("inventory-use:")) onUse(action.slice(14));
    });
  }

  fail(onRescue) {
    this.show("Pod lost", `<p class="modal-copy">A rescue crew has located your pod. Unsold cargo is lost and the recovery operation costs 20% of your credits. Your expedition can continue.</p><div class="menu-actions"><button class="game-button primary" data-action="rescue">Recover to Surface Base</button></div>`, action => {
      if (action === "rescue") { this.close(); onRescue(); }
    });
  }
}
