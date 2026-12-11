import { MAX_Y, MIN_Y, MINERALS, TILE, WORLD_WIDTH } from "./config.js";
import { AudioEngine } from "./audio.js";
import { Controls } from "./controls.js";
import { Particles } from "./particles.js";
import { Player, updatePlayer, useItem } from "./player.js";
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
let saved = null;
try { saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null"); } catch { saved = null; }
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
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ player: player.serialize(), mined: [...world.mined] })); }
  catch { ui.toast("Save unavailable on this device"); }
}

function hooks() {
  return {
    audio,
    toast: message => ui.toast(message),
    shake: amount => { shake = Math.max(shake, amount); },
    damage: amount => particles.burst(player.x, player.y, "#ff6d54", 8, `-${Math.ceil(amount)} HP`),
    float: (text, x, y) => particles.burst(x, y, "#9fe9d7", 1, text),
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
  player.cash = Math.floor(player.cash * 0.8);
  player.inventory = [];
  player.x = 30.5; player.y = 0.55; player.vx = 0; player.vy = 0;
  player.hull = Math.max(30, Math.ceil(player.maxHull * 0.6));
  player.fuel = Math.max(30, Math.ceil(player.maxFuel * 0.6));
  player.oxygen = player.maxOxygen;
  player.dead = false; player.invulnerable = 2;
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
  ui.shop(building.id, player, {
    upgrade, buy,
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
  const input = controls.getState();
  input.up ||= controls.pressed(" ", "space");
  updatePlayer(player, world, input, dt, hooks());
  if (elapsed > 6) { save(); elapsed = 0; }
  particles.update(dt);
  camera.x += (player.x - camera.x) * Math.min(1, dt * 5);
  camera.y += (player.y - camera.y) * Math.min(1, dt * 4);
  ui.update(player);
  const building = player.y <= 1.4 && world.getBuildingAt(player.x);
  document.querySelector("#prompt").textContent = building ? `Press E / INTERACT · ${building.name}` : player.y > 200 ? "ABYSSAL TRENCH · pressure increases with depth" : "";
}

function render() {
  const width = camera.width, height = camera.height;
  ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
  ctx.clearRect(0, 0, width, height);
  const inSpace = camera.y < -20;
  const underwater = camera.y > 200;
  const sky = ctx.createLinearGradient(0, 0, 0, height);
  if (inSpace) { sky.addColorStop(0, "#050817"); sky.addColorStop(1, "#101d36"); }
  else if (underwater) { sky.addColorStop(0, "#06243d"); sky.addColorStop(1, "#07131c"); }
  else { sky.addColorStop(0, "#55a9ce"); sky.addColorStop(.42, "#b8d7ce"); sky.addColorStop(.43, "#68412d"); sky.addColorStop(1, "#191827"); }
  ctx.fillStyle = sky; ctx.fillRect(0, 0, width, height);
  if (inSpace) drawStars();
  const shakeX = shake ? (Math.random() - .5) * shake : 0;
  const shakeY = shake ? (Math.random() - .5) * shake : 0;
  shake = Math.max(0, shake - 0.7);
  ctx.save(); ctx.translate(shakeX, shakeY);
  drawWorld();
  drawPlayer();
  particles.draw(ctx, camera);
  ctx.restore();
  if (underwater) drawWaterCaustics();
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
  ctx.fillStyle = "#8b9b9b"; ctx.fillRect(x, y, size, size);
  ctx.fillStyle = "#d0d5c4"; ctx.fillRect(x, y, size, 4);
  const building = world.buildings.find(b => tileX >= b.x && tileX < b.x + 3);
  if (building && tileX === building.x + 1) {
    ctx.fillStyle = building.color; ctx.fillRect(x + 3, y - size * .82, size - 6, size * .74);
    ctx.fillStyle = "#e9f4f4"; ctx.fillRect(x + 8, y - size * .68, size - 16, 8);
    ctx.fillStyle = "#162a35"; ctx.fillRect(x + size * .37, y - size * .33, size * .28, size * .32);
    ctx.fillStyle = "#f4f8e8"; ctx.font = "bold 8px system-ui"; ctx.textAlign = "center"; ctx.fillText(building.name, x + size / 2, y - size * .92);
  }
}

function drawTile(tile, tx, ty, x, y, size) {
  const info = world.getTileInfo(tile.type);
  ctx.fillStyle = info.color; ctx.fillRect(x, y, size, size);
  const seed = worldHash(tx, ty);
  if (tile.type === "dirt" || tile.type === "granite" || tile.type === "ocean") {
    for (let i = 0; i < 4; i++) {
      ctx.fillStyle = tile.type === "ocean" ? `rgba(94,205,224,${.1 + i * .025})` : `rgba(255,230,190,${.07 + i * .025})`;
      ctx.fillRect(x + worldHash(tx + i, ty) * size, y + worldHash(tx, ty + i) * size, 2, 2);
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
  ctx.save(); ctx.translate(p.x, p.y);
  ctx.fillStyle = "#17232d"; ctx.beginPath(); ctx.moveTo(-s * .28, s * .14); ctx.lineTo(-s * .35, -s * .18); ctx.lineTo(0, -s * .42); ctx.lineTo(s * .35, -s * .18); ctx.lineTo(s * .28, s * .14); ctx.closePath(); ctx.fill();
  ctx.fillStyle = hull; ctx.fill();
  ctx.fillStyle = "#78dfe9"; ctx.beginPath(); ctx.ellipse(0, -s * .1, s * .12, s * .13, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#607483"; ctx.fillRect(-s * .4, s * .12, s * .8, s * .11);
  if (player.upgrades.thruster > 0 && controls.pressed(" ", "space", "thrust", "up")) {
    ctx.fillStyle = player.y > 200 ? "#6eefff" : "#ffbc62";
    ctx.beginPath(); ctx.moveTo(-s * .16, s * .22); ctx.lineTo(0, s * (.3 + Math.random() * .15)); ctx.lineTo(s * .16, s * .22); ctx.fill();
  }
  if (player.upgrades.drill >= 2) {
    ctx.fillStyle = "#c5e0ec"; ctx.fillRect(-s * .035, -s * .52, s * .07, s * .18);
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
document.querySelector("#pause-button").addEventListener("click", () => {
  if (!running) return;
  running = false; save();
  ui.pause(() => { running = true; }, () => {
    localStorage.removeItem(STORAGE_KEY);
    world.mined.clear(); player = new Player(); updateItemButton(); updateHUD();
    ui.menu(() => { running = true; }, resetSave, false);
  });
});
function resetSave() {
  localStorage.removeItem(STORAGE_KEY);
  world.mined.clear();
  player = new Player();
  running = false;
  updateItemButton();
  updateHUD();
}

ui.update(player);
updateItemButton();
ui.menu(() => { audio.ensure(); running = true; save(); }, resetSave, Boolean(saved));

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
