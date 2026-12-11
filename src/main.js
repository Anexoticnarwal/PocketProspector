import { MAX_Y, MIN_Y, MINERALS, TILE, WORLD_WIDTH } from "./config.js";
import { AudioEngine } from "./audio.js";
import { Controls } from "./controls.js";
import { Particles } from "./particles.js";
import { Player, recoverPlayer, updatePlayer, useItem } from "./player.js";
import { decodeSave } from "./save.js";
import { UI } from "./ui.js";
import { World, worldHash } from "./world.js";

const canvas = document.querySelector("#world");
const ctx = canvas.getContext("2d", { alpha: false });
const gameRoot = document.querySelector("#game");
const world = new World();
const particles = new Particles();
const controls = new Controls(gameRoot);
const audio = new AudioEngine();
const ui = new UI();
const STORAGE_KEY = "pocket-prospector-save-v1";
const PREFERENCES_KEY = "pocket-prospector-preferences-v1";
let saved = null;
let saveProblem = false;
let preferences = { haptics: false, leftHanded: false };
try {
  saved = decodeSave(localStorage.getItem(STORAGE_KEY));
} catch (error) {
  saveProblem = true;
  console.error("Could not load the saved expedition", error);
}
try {
  const storedPreferences = JSON.parse(localStorage.getItem(PREFERENCES_KEY) || "null");
  if (storedPreferences && typeof storedPreferences === "object") {
    preferences = {
      haptics: storedPreferences.haptics === true,
      leftHanded: storedPreferences.leftHanded === true,
    };
  }
} catch (error) {
  console.warn("Could not load game preferences", error);
}
controls.setHaptics(preferences.haptics);
document.querySelector(".touch-controls").classList.toggle("left-handed", preferences.leftHanded);
let player = new Player(saved?.player);
if (saved?.mined) world.mined = new Set(saved.mined);
let running = false;
let lastTime = 0;
let accumulator = 0;
let elapsed = 0;
let shake = 0;
const camera = { x: 30.5, y: 0, zoom: TILE, width: innerWidth, height: innerHeight };
const keys = new Map();
let pixelRatio = 1;
const itemOrder = ["fuel", "repair", "charge", "teleport"];
const itemLabels = { fuel: "FUEL", repair: "REPAIR", charge: "CHARGE", teleport: "TELEPORT" };
let selectedItem = 0;

function resize() {
  pixelRatio = Math.min(2.5, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  canvas.width = Math.round(rect.width * pixelRatio);
  canvas.height = Math.round(rect.height * pixelRatio);
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  camera.width = rect.width;
  camera.height = rect.height;
  camera.zoom = Math.max(22, Math.min(40, Math.min(rect.width / 24, rect.height / 15)));
}
window.addEventListener("resize", resize);
window.addEventListener("orientationchange", () => setTimeout(resize, 100));
new ResizeObserver(resize).observe(gameRoot);
resize();

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 2, player: player.serialize(), mined: [...world.mined] }));
  } catch (error) {
    console.error("Could not save the expedition", error);
    ui.toast("Save unavailable on this device");
  }
}

function hooks() {
  return {
    audio,
    toast: message => ui.toast(message),
    shake: amount => { shake = Math.max(shake, amount); },
    damage: amount => particles.burst(player.x, player.y, "#ff6d54", 8, `-${Math.ceil(amount)} HP`),
    float: (text, x, y) => particles.burst(x, y, "#9fe9d7", 1, text),
    mine: (tile, x, y) => particles.burst(
      x + 0.5,
      y + 0.5,
      tile.mineral?.color ?? world.getTileInfo(tile.type).color,
      tile.type === "mineral" ? 10 : 6,
    ),
    fail: () => {
      if (player.dead) return;
      player.dead = true;
      running = false;
      audio.play("explosion");
      shake = 16;
      particles.burst(player.x, player.y, "#ff8c53", 28, "POD LOST");
      setTimeout(() => ui.fail(rescue), 500);
    },
  };
}

function rescue() {
  recoverPlayer(player);
  running = true;
  save();
  ui.toast("Rescued. Your expedition can continue.");
  updateHUD();
}

function upgrade(id) {
  const tier = player.upgrades[id];
  if (tier >= 5) return false;
  const cost = [100, 350, 900, 2500, 7000][tier];
  if (player.cash < cost) return false;
  player.cash -= cost;
  player.upgrades[id]++;
  player.syncStats();
  if (id === "hull") player.hull = Math.min(player.maxHull, player.hull + 60);
  if (id === "tank") { player.fuel = Math.min(player.maxFuel, player.fuel + 50); player.oxygen = player.maxOxygen; }
  ui.toast(`${id[0].toUpperCase() + id.slice(1)} upgraded`);
  save(); updateHUD();
  return true;
}

function buy(id) {
  const item = { fuel: 50, repair: 75, charge: 100, teleport: 250 }[id];
  if (!item || player.cash < item) return false;
  player.cash -= item;
  player.items[id]++;
  save(); updateHUD(); updateItemButton();
  return true;
}

function interact() {
  const building = world.getBuildingAt(player.x);
  if (!building || player.y > 1.3) { ui.toast("Land beside a base building to interact"); return; }
  running = false;
  ui.shop(building.id, player, {
    upgrade, buy,
    resume: () => { running = true; },
    sell: () => {
      const total = player.inventory.reduce((sum, id) => sum + (MINERALS.find(m => m.id === id)?.price ?? 0), 0);
      player.cash += total; player.inventory = []; audio.play("cash"); ui.toast(`Cargo sold for $${total}`); save(); updateHUD();
    },
    refuel: () => {
      const cost = Math.ceil((player.maxFuel - player.fuel) * 0.4);
      if (player.cash >= cost) { player.cash -= cost; player.fuel = player.maxFuel; player.oxygen = player.maxOxygen; save(); updateHUD(); }
      else ui.toast("Not enough credits");
    },
    repair: () => {
      const cost = Math.ceil((player.maxHull - player.hull) * 0.6);
      if (player.cash >= cost) { player.cash -= cost; player.hull = player.maxHull; save(); updateHUD(); }
      else ui.toast("Not enough credits");
    },
  });
}

function handleActions() {
  for (const action of controls.takeActions()) {
    if (action === "interact") interact();
    if (action === "use-item" && useItem(player, world, hooks(), itemOrder[selectedItem])) {
      save(); updateItemButton();
    }
    if (!running) return;
    if (action === "cycle-item") {
      selectedItem = (selectedItem + 1) % itemOrder.length;
      updateItemButton();
    }
  }
  if (controls.pressed("e") && !keys.get("e")) { interact(); keys.set("e", true); }
  if (!controls.pressed("e")) keys.set("e", false);
  if (controls.pressed(" ") && !keys.get("space")) { audio.ensure(); if (player.upgrades.thruster) audio.play("thrust"); keys.set("space", true); }
  if (!controls.pressed(" ")) keys.set("space", false);
}

function updateItemButton() {
  const id = itemOrder[selectedItem];
  document.querySelector("#item-button").textContent = `USE ${itemLabels[id]} ${player.items[id]}`;
}

function update(dt) {
  if (!running) return;
  elapsed += dt;
  handleActions();
  if (!running) return;
  const input = controls.getState();
  input.up ||= controls.pressed(" ", "space");
  updatePlayer(player, world, input, dt, hooks());
  if (elapsed > 6) { save(); elapsed = 0; }
  particles.update(dt);
  camera.x += (player.x - camera.x) * Math.min(1, dt * 5);
  camera.y += (player.y - camera.y) * Math.min(1, dt * 4);
  ui.update(player);
  const building = player.y <= 1.4 && world.getBuildingAt(player.x);
  const prompt = building ? `Press E / SHOP · ${building.name}` : player.y > 200 ? "ABYSSAL TRENCH · pressure increases with depth" : "";
  const promptElement = document.querySelector("#prompt");
  if (promptElement.textContent !== prompt) promptElement.textContent = prompt;
}

function render() {
  const width = camera.width, height = camera.height;
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const inSpace = camera.y < -20;
  const underwater = camera.y > 200;
  const underground = camera.y > 1 && !underwater;
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  if (inSpace) { sky.addColorStop(0, "#050817"); sky.addColorStop(1, "#101d36"); }
  else if (underwater) { sky.addColorStop(0, "#06243d"); sky.addColorStop(1, "#07131c"); }
  else if (underground) { sky.addColorStop(0, "#302431"); sky.addColorStop(.55, "#1c1b25"); sky.addColorStop(1, "#10151c"); }
  else { sky.addColorStop(0, "#55a9ce"); sky.addColorStop(.42, "#b8d7ce"); sky.addColorStop(.43, "#68412d"); sky.addColorStop(1, "#191827"); }
  ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height);
  if (inSpace) drawStars();
  else if (underground) drawStrata();
  else if (!underwater) drawSurfaceSky();
  const shakeX = shake ? (Math.random() - .5) * shake : 0;
  const shakeY = shake ? (Math.random() - .5) * shake : 0;
  shake = Math.max(0, shake - 0.7);
  ctx.save(); ctx.translate(shakeX, shakeY);
  drawWorld();
  if (underground || underwater) drawCaveLight(underwater);
  drawPlayer();
  particles.draw(ctx, camera);
  ctx.restore();
  if (underwater) drawWaterCaustics();
}

function drawSurfaceSky() {
  const sunX = camera.width * .82;
  const sunY = camera.height * .18;
  const glow = ctx.createRadialGradient(sunX, sunY, 2, sunX, sunY, 74);
  glow.addColorStop(0, "#fff6cb");
  glow.addColorStop(.22, "#ffe9a8b8");
  glow.addColorStop(1, "#ffe9a800");
  ctx.fillStyle = glow;
  ctx.fillRect(sunX - 74, sunY - 74, 148, 148);
  ctx.fillStyle = "#fff4c9";
  ctx.beginPath();
  ctx.arc(sunX, sunY, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = .2;
  ctx.fillStyle = "#f4ffff";
  for (let i = 0; i < 4; i++) {
    const x = ((i * 193 - camera.x * 12) % (camera.width + 140) + camera.width + 140) % (camera.width + 140) - 70;
    const y = camera.height * (.13 + (i % 2) * .1);
    ctx.beginPath();
    ctx.ellipse(x, y, 44, 8, 0, 0, Math.PI * 2);
    ctx.ellipse(x + 24, y - 4, 25, 10, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawStrata() {
  const firstBand = Math.floor((camera.y - camera.height / camera.zoom / 2) / 8);
  const lastBand = Math.ceil((camera.y + camera.height / camera.zoom / 2) / 8);
  for (let band = firstBand; band <= lastBand; band++) {
    const y = screen(0, band * 8).y;
    const seed = worldHash(band, 11);
    ctx.strokeStyle = `rgba(218, 164, 119, ${.025 + seed * .035})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, y + seed * 5);
    ctx.lineTo(camera.width * (.3 + seed * .3), y + seed * 5);
    ctx.stroke();
  }
}

function drawCaveLight(underwater) {
  const p = screen(player.x, player.y);
  const radius = camera.zoom * (underwater ? 8 : 7);
  const light = ctx.createRadialGradient(p.x, p.y, camera.zoom, p.x, p.y, radius);
  light.addColorStop(0, underwater ? "rgba(58, 202, 220, .16)" : "rgba(255, 183, 111, .14)");
  light.addColorStop(1, "rgba(0, 0, 0, 0)");
  ctx.fillStyle = light;
  ctx.fillRect(p.x - radius, p.y - radius, radius * 2, radius * 2);
  const vignette = ctx.createRadialGradient(camera.width / 2, camera.height / 2, camera.height * .12, camera.width / 2, camera.height / 2, camera.width * .68);
  vignette.addColorStop(0, "rgba(0, 0, 0, 0)");
  vignette.addColorStop(1, "rgba(0, 0, 0, .34)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, camera.width, camera.height);
}

function screen(x, y) {
  return { x: (x - camera.x) * camera.zoom + camera.width / 2, y: (y - camera.y) * camera.zoom + camera.height / 2 };
}

function drawStars() {
  ctx.fillStyle = "#d3e6ff";
  for (let i = 0; i < 100; i++) {
    const x = (worldHash(i, 2) * camera.width - (camera.x * 6) % camera.width + camera.width) % camera.width;
    const y = (worldHash(i, 8) * camera.height - (camera.y * 3) % camera.height + camera.height) % camera.height;
    ctx.globalAlpha = .3 + (Math.sin(performance.now() * .001 + i) + 1) * .25;
    ctx.fillRect(x, y, i % 9 === 0 ? 2 : 1, i % 9 === 0 ? 2 : 1);
  }
  ctx.globalAlpha = 1;
}

function drawWorld() {
  const halfX = camera.width / camera.zoom / 2 + 2;
  const halfY = camera.height / camera.zoom / 2 + 2;
  const left = Math.max(0, Math.floor(camera.x - halfX));
  const right = Math.min(WORLD_WIDTH - 1, Math.ceil(camera.x + halfX));
  const top = Math.floor(camera.y - halfY);
  const bottom = Math.ceil(camera.y + halfY);
  for (let y = Math.max(MIN_Y, top); y <= Math.min(MAX_Y, bottom); y++) {
    for (let x = left; x <= right; x++) {
      const p = screen(x, y);
      const size = camera.zoom + .5;
      if (y === 0) { drawBase(x, p.x, p.y, size); continue; }
      const tile = world.tileAt(x, y);
      if (!tile) continue;
      if (tile.type === "vent") { drawVent(p.x, p.y, size); continue; }
      drawTile(tile, x, y, p.x, p.y, size);
    }
  }
}

function drawBase(tileX, x, y, size) {
  const ground = ctx.createLinearGradient(x, y, x, y + size);
  ground.addColorStop(0, "#b1a384");
  ground.addColorStop(.16, "#63756f");
  ground.addColorStop(1, "#35434a");
  ctx.fillStyle = ground; ctx.fillRect(x, y, size, size);
  ctx.fillStyle = "#e7d09a"; ctx.fillRect(x, y, size, 3);
  const building = world.buildings.find(b => tileX >= b.x && tileX < b.x + 3);
  if (building && tileX === building.x) {
    const bx = x + 3;
    const by = y - size * 1.36;
    const bw = size * 3 - 6;
    const bh = size * 1.36;
    const shell = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
    shell.addColorStop(0, "#233747");
    shell.addColorStop(.48, building.color);
    shell.addColorStop(1, "#182832");
    ctx.fillStyle = shell;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = "#d7f0db88";
    ctx.lineWidth = 1;
    ctx.strokeRect(bx + .5, by + .5, bw - 1, bh - 1);
    ctx.fillStyle = "#1a2730";
    ctx.fillRect(bx + bw * .1, by + bh * .19, bw * .8, bh * .31);
    ctx.fillStyle = "#baf4ed";
    ctx.globalAlpha = .8;
    ctx.fillRect(bx + bw * .14, by + bh * .23, bw * .72, bh * .06);
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#14242f";
    ctx.fillRect(bx + bw * .41, by + bh * .61, bw * .18, bh * .39);
    ctx.fillStyle = building.color;
    ctx.fillRect(bx - 3, by + bh * .88, bw + 6, 3);
    ctx.fillStyle = "#f4f8e8";
    ctx.font = `bold ${Math.max(7, size * .22)}px system-ui`;
    ctx.textAlign = "center";
    ctx.shadowColor = "#000";
    ctx.shadowBlur = 4;
    ctx.fillText(building.name, bx + bw / 2, by - 4);
    ctx.shadowBlur = 0;
  }
}

function drawTile(tile, tx, ty, x, y, size) {
  const info = world.getTileInfo(tile.type);
  ctx.fillStyle = info.color; ctx.fillRect(x, y, size, size);
  if (tile.type === "dirt" || tile.type === "granite" || tile.type === "ocean" || tile.type === "obsidian" || tile.type === "spaceRock") {
    ctx.fillStyle = "rgba(255,255,255,.07)";
    ctx.fillRect(x + 1, y + 1, size - 2, Math.max(2, size * .08));
    ctx.fillStyle = "rgba(0,0,0,.12)";
    ctx.fillRect(x + 1, y + size * .82, size - 2, size * .18 - 1);
  }
  const seed = worldHash(tx, ty);
  if (tile.type === "dirt" || tile.type === "granite" || tile.type === "ocean") {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = tile.type === "ocean" ? `rgba(94,205,224,${.1 + i * .025})` : `rgba(255,230,190,${.07 + i * .025})`;
      ctx.fillRect(x + worldHash(tx + i, ty) * size, y + worldHash(tx, ty + i) * size, Math.max(2, size * .07), Math.max(2, size * .07));
    }
    if (tile.type !== "ocean") {
      ctx.strokeStyle = "rgba(16, 14, 18, .24)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x + size * (.2 + seed * .15), y + size * .46);
      ctx.lineTo(x + size * (.55 + seed * .2), y + size * .5);
      ctx.stroke();
    }
  } else if (tile.type === "obsidian" || tile.type === "spaceRock") {
    ctx.strokeStyle = "#b5a4ff66"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(x + 5, y + 6); ctx.lineTo(x + size - 5, y + size - 4); ctx.stroke();
  } else if (tile.type === "lava") {
    ctx.fillStyle = `rgba(255,${90 + Math.sin(performance.now() * .006 + tx) * 40},15,.8)`;
    ctx.fillRect(x + 3, y + 4 + Math.sin(performance.now() * .004 + ty) * 2, size - 6, size - 8);
    ctx.shadowColor = "#ff5522"; ctx.shadowBlur = 12; ctx.fillRect(x + 9, y + 10, 5, 4); ctx.shadowBlur = 0;
  } else if (tile.type === "gas") {
    ctx.fillStyle = "#d5ee8a"; ctx.globalAlpha = .5 + Math.sin(performance.now() * .005 + seed * 9) * .25;
    ctx.beginPath(); ctx.arc(x + size / 2, y + size / 2, size * .27, 0, Math.PI * 2); ctx.fill(); ctx.globalAlpha = 1;
  } else if (tile.type === "mineral") {
    const color = tile.mineral.color;
    ctx.fillStyle = "#0c1118"; ctx.fillRect(x + 4, y + 4, size - 8, size - 8);
    ctx.strokeStyle = color; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(x + 4, y + size * .72); ctx.lineTo(x + size * .38, y + size * .27); ctx.lineTo(x + size * .55, y + size * .55); ctx.lineTo(x + size - 5, y + size * .28); ctx.stroke();
    ctx.fillStyle = color; ctx.beginPath(); ctx.arc(x + size * (.35 + seed * .3), y + size * .4, size * .12, 0, Math.PI * 2); ctx.fill();
    ctx.shadowColor = color; ctx.shadowBlur = 9; ctx.fill(); ctx.shadowBlur = 0;
  }
  ctx.strokeStyle = "#00000020"; ctx.lineWidth = 1; ctx.strokeRect(x, y, size, size);
}

function drawVent(x, y, size) {
  ctx.fillStyle = "#e38647"; ctx.fillRect(x, y + size * .65, size, size * .35);
  ctx.fillStyle = "#f4b888";
  for (let i = 0; i < 3; i++) {
    const rise = (performance.now() * .02 + i * 13) % 30;
    ctx.globalAlpha = 1 - rise / 36;
    ctx.beginPath(); ctx.arc(x + size * (.25 + i * .25), y + size * .55 - rise, 3 + rise * .1, 0, Math.PI * 2); ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawPlayer() {
  const p = screen(player.x, player.y);
  const s = camera.zoom;
  const colors = ["#d9e7eb", "#6dbbcf", "#a274f5", "#48e2ca", "#d49767", "#e4f6fd"];
  const hull = colors[Math.min(5, player.upgrades.hull)];
  if (player.invulnerable > 0 && Math.floor(performance.now() / 90) % 2 === 0) return;
  ctx.save(); ctx.translate(p.x, p.y);
  ctx.shadowColor = player.y > 200 ? "#6eefff" : "#ffbc62";
  ctx.shadowBlur = 9;
  ctx.fillStyle = "#18232b";
  ctx.fillRect(-s * .39, s * .12, s * .78, s * .19);
  ctx.shadowBlur = 0;
  ctx.fillStyle = "#8799a0";
  ctx.fillRect(-s * .32, s * .14, s * .64, s * .1);
  ctx.fillStyle = "#263b47";
  ctx.fillRect(-s * .34, -s * .23, s * .68, s * .35);
  ctx.fillStyle = hull;
  ctx.beginPath();
  ctx.moveTo(-s * .32, -s * .12);
  ctx.lineTo(-s * .22, -s * .36);
  ctx.lineTo(0, -s * .43);
  ctx.lineTo(s * .22, -s * .36);
  ctx.lineTo(s * .32, -s * .12);
  ctx.lineTo(s * .24, s * .08);
  ctx.lineTo(-s * .24, s * .08);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = "#eef9e7";
  ctx.lineWidth = Math.max(1, s * .035);
  ctx.stroke();
  ctx.fillStyle = "#152b38";
  ctx.beginPath(); ctx.ellipse(0, -s * .2, s * .13, s * .12, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#9ceeff";
  ctx.beginPath(); ctx.ellipse(0, -s * .21, s * .095, s * .075, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#dbe6d4";
  ctx.fillRect(-s * .4, -s * .08, s * .09, s * .22);
  ctx.fillRect(s * .31, -s * .08, s * .09, s * .22);
  ctx.fillStyle = "#f0d384";
  ctx.fillRect(-s * .24, s * .29, s * .11, s * .05);
  ctx.fillRect(s * .13, s * .29, s * .11, s * .05);
  if (player.upgrades.thruster > 0 && controls.pressed(" ", "space", "thrust", "up")) {
    ctx.fillStyle = player.y > 200 ? "#6eefff" : "#ffbc62";
    const flame = s * (.32 + Math.random() * .22);
    ctx.beginPath(); ctx.moveTo(-s * .13, s * .28); ctx.lineTo(0, flame); ctx.lineTo(s * .13, s * .28); ctx.fill();
  }
  if (player.upgrades.drill >= 2) {
    ctx.fillStyle = "#c5e0ec"; ctx.fillRect(-s * .035, -s * .57, s * .07, s * .18);
    ctx.fillStyle = "#eff8df";
    ctx.beginPath();
    ctx.moveTo(-s * .07, -s * .57);
    ctx.lineTo(0, -s * .72);
    ctx.lineTo(s * .07, -s * .57);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawWaterCaustics() {
  ctx.save(); ctx.globalAlpha = .13; ctx.strokeStyle = "#71eff0"; ctx.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const y = ((i * 51 + performance.now() * .018) % camera.height);
    ctx.beginPath(); ctx.moveTo(0, y);
    for (let x = 0; x <= camera.width; x += 35) ctx.lineTo(x, y + Math.sin(x * .03 + i + performance.now() * .001) * 6);
    ctx.stroke();
  }
  ctx.restore();
}

function updateHUD() { ui.update(player); }

document.querySelector("#mute-button").addEventListener("click", event => {
  audio.muted = !audio.muted;
  event.currentTarget.textContent = audio.muted ? "×" : "♪";
  event.currentTarget.setAttribute("aria-label", audio.muted ? "Unmute sound" : "Mute sound");
});
document.querySelector("#settings-button").addEventListener("click", () => {
  if (!running) return;
  running = false;
  ui.settings(preferences, {
    resume: () => { running = true; },
    toggleHaptics: () => {
      preferences.haptics = !preferences.haptics;
      controls.setHaptics(preferences.haptics);
      savePreferences();
    },
    toggleLayout: () => {
      preferences.leftHanded = !preferences.leftHanded;
      document.querySelector(".touch-controls").classList.toggle("left-handed", preferences.leftHanded);
      savePreferences();
    },
  });
});
document.querySelector("#pause-button").addEventListener("click", () => {
  if (!running) return;
  running = false; save();
  ui.pause(() => { running = true; }, () => {
    if (!resetSave()) return false;
    return () => ui.menu(() => { running = true; }, resetSave, false);
  });
});
function savePreferences() {
  try {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify(preferences));
  } catch (error) {
    console.error("Could not save game preferences", error);
    ui.toast("Settings could not be saved");
  }
}

function resetSave() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch (error) {
    console.error("Could not reset the saved expedition", error);
    ui.toast("Save reset failed");
    return false;
  }
  world.mined.clear();
  player = new Player();
  running = false;
  updateItemButton();
  updateHUD();
  saveProblem = false;
  return true;
}

ui.update(player);
updateItemButton();
ui.menu(() => { audio.ensure(); running = true; save(); }, resetSave, Boolean(saved), saveProblem);

function frame(time) {
  if (!lastTime) lastTime = time;
  const frameTime = Math.min(.1, (time - lastTime) / 1000);
  lastTime = time;
  accumulator += frameTime;
  const step = 1 / 60;
  while (accumulator >= step) { update(step); accumulator -= step; }
  render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
