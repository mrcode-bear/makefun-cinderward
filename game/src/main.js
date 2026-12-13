// Cinderward shell: input, animation, and every pixel of the interface.
// Rules live in engine.js; this file asks the engine what is legal, shows
// it plainly (blue roads, red reach, honest forecasts), and animates the
// answer. Mouse and keyboard drive the same commands.

import { COLS, ROWS, MAP, TERRAIN, DIFFICULTIES, OBJECTIVE } from "./data.js";
import {
  newBattle, unitAt, sideUnits, reachable, pathTo, strikeTiles, foesInRange,
  forecast, strike, heal, checkEnd, rank, planEnemyTurn, ashlordCleaveTargets,
  startWardenPhase, terrainAt, dist, key,
} from "./engine.js";
import { paintTile, paintUnit, shade } from "./art.js";
import { sfx, startBed, setMuted, isMuted } from "./audio.js";

const W = 1280, H = 760;
const TILE = 68, OX = 24, OY = 104;
const PANEL_X = 856, PANEL_W = 400;
const canvas = document.getElementById("board");
const ctx = canvas.getContext("2d");

const params = new URLSearchParams(location.search);
const shot = params.get("shot");
const seedParam = Number(params.get("seed") ?? 7) || 7;

let screen = "title";           // title | battle
let difficulty = "standard";
let state = null;               // engine battle
let mode = "idle";              // idle | selected | menu | target | swift
let selected = null;            // warden being commanded
let reach = null;               // reachable() map for the selected warden
let moveOrigin = null;          // where the selected warden stood before moving
let targetKind = null;          // attack | volley | nova | mend
let hover = { x: 2, y: 4 };
let cursor = { x: 2, y: 4 };
let busy = false;               // an animation or the enemy phase is running
let banner = null;              // { text, sub, until }
let helpOpen = false;
let shake = 0;
let buttons = [];
const particles = [];
const floaters = [];
const projectiles = [];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const tileCenter = (x, y) => ({ px: OX + x * TILE + TILE / 2, py: OY + y * TILE + TILE / 2 });
const log = (line) => { state.log.push(line); if (state.log.length > 40) state.log.shift(); };

function startBattle(diff = difficulty, seed = seedParam) {
  difficulty = diff;
  state = newBattle({ difficulty: diff, seed });
  screen = "battle";
  mode = "idle";
  selected = null;
  reach = null;
  busy = false;
  particles.length = 0;
  floaters.length = 0;
  showBanner("Round 1", "Wardens — hold the shrine");
  sfx.horn();
  startBed();
}

function showBanner(text, sub = "") {
  banner = { text, sub, until: performance.now() + 1500 };
}

// --- selection and commands ----------------------------------------------

function selectUnit(unit) {
  selected = unit;
  mode = "selected";
  moveOrigin = { x: unit.x, y: unit.y };
  reach = reachable(state, unit);
  cursor = { x: unit.x, y: unit.y };
  sfx.select();
}

function deselect() {
  selected = null;
  mode = "idle";
  reach = null;
  targetKind = null;
}

function undoMove() {
  if (!selected || !moveOrigin) return;
  selected.x = moveOrigin.x;
  selected.y = moveOrigin.y;
  selected.moved = false;
  reach = reachable(state, selected);
  mode = "selected";
  sfx.cancel();
}

async function animatePath(unit, path) {
  for (let i = 1; i < path.length; i++) {
    const from = { x: unit.x, y: unit.y };
    const to = path[i];
    const steps = 7;
    for (let s = 1; s <= steps; s++) {
      unit._px = from.x + (to.x - from.x) * (s / steps);
      unit._py = from.y + (to.y - from.y) * (s / steps) - Math.sin((s / steps) * Math.PI) * 0.08;
      await sleep(16);
    }
    unit.x = to.x; unit.y = to.y;
    unit._px = null; unit._py = null;
    sfx.step();
  }
}

function burst(px, py, colour, count = 16, speed = 2.6) {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const v = (0.4 + Math.random()) * speed;
    particles.push({
      x: px, y: py, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - 1.1,
      life: 1, decay: 0.02 + Math.random() * 0.025, size: 2 + Math.random() * 3.4, colour,
    });
  }
}

function floater(px, py, text, colour = "#ffe9a8", big = false) {
  floaters.push({ x: px, y: py, text, colour, big, life: 1 });
}

async function lunge(unit) {
  for (const pose of [0.4, 0.85, 1, 0.55, 0.2, 0]) {
    unit._pose = pose;
    await sleep(34);
  }
  unit._pose = 0;
}

async function flyProjectile(from, to, colour) {
  const a = tileCenter(from.x, from.y);
  const b = tileCenter(to.x, to.y);
  const p = { x: a.px, y: a.py - 18, tx: b.px, ty: b.py - 14, t: 0, colour };
  projectiles.push(p);
  while (p.t < 1) {
    p.t = Math.min(1, p.t + 0.09);
    await sleep(16);
  }
  projectiles.splice(projectiles.indexOf(p), 1);
}

const RANGED_KINDS = new Set(["archer", "mage", "cleric", "spitter"]);

// Resolve one strike with its full theatre: lunge or projectile, burst,
// floating number, a fall if it kills, then the counter-blow if the
// defender still stands within reach of the attacker.
async function resolveStrike(attacker, defender, { atkBonus = 0, allowCounter = true } = {}) {
  const ranged = dist(attacker, defender) > 1 || RANGED_KINDS.has(attacker.kind);
  if (ranged) {
    if (attacker.kind === "archer") sfx.bow();
    else if (attacker.kind === "spitter") sfx.magic();
    else sfx.magic();
    await flyProjectile(attacker, defender, attacker.side === "warden" ? "#ffd98a" : "#a8e063");
  } else {
    sfx.sword();
    await lunge(attacker);
  }
  const result = strike(state, attacker, defender, { atkBonus });
  const c = tileCenter(defender.x, defender.y);
  if (!result.hit) {
    floater(c.px, c.py - 34, "MISS", "#cfd8ff");
    sfx.miss();
    log(`${attacker.name} strikes at ${defender.name} — and misses.`);
  } else {
    burst(c.px, c.py - 14, result.crit ? "#ffd23c" : defender.side === "ash" ? "#ff8a4a" : "#ff6b6b", result.crit ? 26 : 15);
    floater(c.px, c.py - 38, `-${result.damage}${result.crit ? " CRIT" : ""}`, result.crit ? "#ffd23c" : "#ffe9a8", result.crit);
    sfx.hurt();
    log(`${attacker.name} hits ${defender.name} for ${result.damage}${result.crit ? " — a telling blow!" : "."}`);
    if (result.died) {
      defender._fade = 1;
      burst(c.px, c.py - 12, "#9a8f7d", 30, 3.2);
      sfx.death();
      log(defender.side === "ash" ? `${defender.name} crumbles to ash.` : `${defender.name} has fallen!`);
      await sleep(420);
    }
  }
  checkEnd(state);
  if (allowCounter && defender.alive && attacker.alive && !state.over) {
    const d = dist(attacker, defender);
    if (d >= defender.range[0] && d <= defender.range[1]) {
      await sleep(180);
      log(`${defender.name} answers!`);
      await resolveStrike(defender, attacker, { allowCounter: false });
    }
  }
  return result;
}

async function finishActivation(unit) {
  unit.acted = true;
  deselect();
  checkEnd(state);
  if (state.over) return endBattle();
  if (sideUnits(state, "warden").every((u) => u.acted)) {
    await sleep(550);
    await enemyPhase();
  }
}

function endBattle() {
  const won = state.over === "victory";
  if (won) {
    sfx.victory();
    const order = ["D", "C", "B", "A", "S"];
    const prev = localStorage.getItem("cinderward-best-" + difficulty);
    if (!prev || order.indexOf(rank(state)) > order.indexOf(prev)) {
      localStorage.setItem("cinderward-best-" + difficulty, rank(state));
    }
    log("The last of the ash-host scatters. The lantern still burns.");
  } else {
    sfx.defeat();
    log("The lantern gutters… and goes out.");
  }
  showBanner(won ? "VICTORY" : "DEFEAT", won ? `The shrine stands — rank ${rank(state)}` : "The pass belongs to the ash");
}

// --- warden abilities ------------------------------------------------------

async function useAbility(unit) {
  const ability = unit.ability;
  if (unit.cdLeft > 0) return;
  if (ability.id === "cleave") {
    const targets = sideUnits(state, "ash").filter((u) => dist(unit, u) === 1);
    if (!targets.length) { floater(...Object.values(tileCenter(unit.x, unit.y)), "No foe beside Bram", "#cfd8ff"); return; }
    busy = true;
    unit.cdLeft = ability.cd;
    log(`Bram cleaves in a great arc!`);
    sfx.sword();
    await lunge(unit);
    for (const target of [...targets]) await resolveStrike(unit, target, { allowCounter: false });
    busy = false;
    await finishActivation(unit);
  } else if (ability.id === "swiftstep") {
    mode = "swift";
    reach = reachable(state, unit, { ignoreTerrain: true });
    sfx.select();
  } else if (ability.id === "volley") {
    mode = "target"; targetKind = "volley"; sfx.select();
  } else if (ability.id === "nova") {
    mode = "target"; targetKind = "nova"; sfx.select();
  } else if (ability.id === "mend") {
    mode = "target"; targetKind = "mend"; sfx.select();
  }
}

async function confirmTarget(tx, ty) {
  const unit = selected;
  const target = unitAt(state, tx, ty);
  busy = true;
  if (targetKind === "attack" && target?.side === "ash") {
    await resolveStrike(unit, target);
  } else if (targetKind === "volley" && target?.side === "ash") {
    unit.cdLeft = unit.ability.cd;
    log(`Sella looses a skyfall volley at ${target.name}!`);
    await resolveStrike(unit, target, { atkBonus: 3 });
  } else if (targetKind === "mend" && target?.side === "warden") {
    unit.cdLeft = unit.ability.cd;
    sfx.heal();
    const c = tileCenter(target.x, target.y);
    burst(c.px, c.py - 16, "#ffe9a8", 20, 1.8);
    const mended = heal(state, unit, target, 14);
    floater(c.px, c.py - 38, `+${mended}`, "#a8e063", true);
    log(`Mira mends ${target.name} for ${mended} HP.`);
    await sleep(420);
  } else if (targetKind === "nova") {
    unit.cdLeft = unit.ability.cd;
    log(`Orin calls the ember down!`);
    sfx.nova();
    shake = 9;
    const c = tileCenter(tx, ty);
    burst(c.px, c.py - 10, "#ff8a4a", 46, 4.4);
    burst(c.px, c.py - 10, "#ffd23c", 26, 3);
    await sleep(260);
    const caught = state.units.filter((u) =>
      u.alive && u !== unit && Math.abs(u.x - tx) <= 1 && Math.abs(u.y - ty) <= 1);
    for (const victim of caught) await resolveStrike(unit, victim, { allowCounter: false });
  } else {
    busy = false;
    return;
  }
  busy = false;
  targetKind = null;
  await finishActivation(unit);
}

// --- the ash-host phase ----------------------------------------------------

async function enemyPhase() {
  if (state.over || busy) return;
  busy = true;
  deselect();
  state.phase = "ash";
  showBanner("Ash-host phase", "Brace yourselves");
  sfx.horn();
  await sleep(950);
  for (const enemy of state.units.filter((u) => u.side === "ash")) {
    if (!enemy.alive || state.over) continue;
    const plan = planEnemyTurn(state, enemy);
    if (plan.path.length > 1) await animatePath(enemy, plan.path);
    const cleave = ashlordCleaveTargets(state, enemy);
    if (cleave.length) {
      log(`The Ashlord sweeps his burning brand in a circle!`);
      sfx.nova();
      shake = 6;
      await lunge(enemy);
      for (const target of cleave) if (target.alive) await resolveStrike(enemy, target, { allowCounter: false });
    } else if (plan.action?.type === "strike" && plan.action.target.alive) {
      await resolveStrike(enemy, plan.action.target);
    }
    checkEnd(state);
    await sleep(240);
  }
  busy = false;
  if (state.over) return endBattle();
  state.round++;
  startWardenPhase(state);
  showBanner(`Round ${state.round}`, "Wardens — your move");
  log(`— Round ${state.round}. The wardens move.`);
  const first = sideUnits(state, "warden").find((u) => !u.acted);
  if (first) cursor = { x: first.x, y: first.y };
}

// --- input -----------------------------------------------------------------

function boardTileFromEvent(event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * (W / rect.width);
  const py = (event.clientY - rect.top) * (H / rect.height);
  return { px, py, x: Math.floor((px - OX) / TILE), y: Math.floor((py - OY) / TILE) };
}

async function boardClick(x, y) {
  if (busy || screen !== "battle" || state.over) return;
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return;
  cursor = { x, y };
  const clicked = unitAt(state, x, y);

  if (mode === "idle") {
    if (clicked?.side === "warden" && !clicked.acted) selectUnit(clicked);
    return;
  }
  if (mode === "selected") {
    if (clicked === selected) { mode = "menu"; sfx.confirm(); return; }
    if (clicked?.side === "warden" && !clicked.acted) { selectUnit(clicked); return; }
    if (clicked?.side === "ash" && foesInRange(state, selected).includes(clicked)) {
      mode = "target"; targetKind = "attack";
      await confirmTarget(x, y);
      return;
    }
    if (reach?.has(key(x, y))) {
      busy = true;
      const path = pathTo(reach, x, y);
      await animatePath(selected, path);
      selected.moved = true;
      busy = false;
      mode = "menu";
      sfx.confirm();
      return;
    }
    deselect();
    return;
  }
  if (mode === "menu") {
    if (clicked?.side === "ash" && foesInRange(state, selected).includes(clicked)) {
      mode = "target"; targetKind = "attack";
      await confirmTarget(x, y);
    }
    return;
  }
  if (mode === "swift") {
    if (reach?.has(key(x, y))) {
      busy = true;
      selected.cdLeft = selected.ability.cd;
      log(`Wren slips through the pines like a rumour.`);
      await animatePath(selected, pathTo(reach, x, y));
      busy = false;
      mode = "menu";
      reach = null;
    } else {
      mode = "menu";
    }
    return;
  }
  if (mode === "target") {
    if (validTargetTile(x, y)) await confirmTarget(x, y);
    else { mode = "menu"; targetKind = null; sfx.cancel(); }
  }
}

function validTargetTile(x, y) {
  if (!selected) return false;
  const d = Math.abs(x - selected.x) + Math.abs(y - selected.y);
  const target = unitAt(state, x, y);
  switch (targetKind) {
    case "attack": return target?.side === "ash" && d >= selected.range[0] && d <= selected.range[1];
    case "volley": return target?.side === "ash" && d >= 2 && d <= 4;
    case "mend": return target?.side === "warden" && d <= 2 && target.hp < target.maxHp;
    case "nova": return d >= 1 && d <= 2;
    default: return false;
  }
}

canvas.addEventListener("pointermove", (event) => {
  const t = boardTileFromEvent(event);
  hover = { x: t.x, y: t.y };
});
canvas.addEventListener("click", async (event) => {
  canvas.focus();
  const t = boardTileFromEvent(event);
  const hit = buttons.find((b) => !b.disabled && t.px >= b.x && t.px <= b.x + b.w && t.py >= b.y && t.py <= b.y + b.h);
  if (hit) { hit.action(); return; }
  await boardClick(t.x, t.y);
});
canvas.addEventListener("contextmenu", (event) => {
  event.preventDefault();
  if (busy || screen !== "battle") return;
  if (mode === "target" || mode === "swift") { mode = "menu"; targetKind = null; }
  else if ((mode === "menu" || mode === "selected") && selected?.moved) undoMove();
  else deselect();
  sfx.cancel();
});

window.addEventListener("keydown", async (event) => {
  const k = event.key.toLowerCase();
  if (k === "m") { setMuted(!isMuted()); return; }
  if (k === "h") { helpOpen = !helpOpen; return; }
  if (screen === "title") {
    if (k === "1") difficulty = "story";
    if (k === "2") difficulty = "standard";
    if (k === "3") difficulty = "hard";
    if (k === "enter" || k === " ") { event.preventDefault(); startBattle(); }
    return;
  }
  if (state?.over) {
    if (k === "enter" || k === "r") startBattle();
    if (k === "escape") screen = "title";
    return;
  }
  if (busy) return;
  const moves = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
  if (moves[k]) {
    event.preventDefault();
    cursor.x = Math.max(0, Math.min(COLS - 1, cursor.x + moves[k][0]));
    cursor.y = Math.max(0, Math.min(ROWS - 1, cursor.y + moves[k][1]));
    hover = { ...cursor };
    sfx.select();
    return;
  }
  if (k === "tab") {
    event.preventDefault();
    const ready = sideUnits(state, "warden").filter((u) => !u.acted);
    if (ready.length) {
      const next = ready[(ready.findIndex((u) => u === selected) + 1) % ready.length];
      selectUnit(next);
    }
    return;
  }
  if (k === "enter") { await boardClick(cursor.x, cursor.y); return; }
  if (k === "escape") {
    if (mode === "target" || mode === "swift") { mode = "menu"; targetKind = null; }
    else if (selected?.moved) undoMove();
    else deselect();
    return;
  }
  if (k === " ") {
    event.preventDefault();
    if (mode === "idle" || mode === "selected") { deselect(); await enemyPhase(); }
    return;
  }
  if (k === "r") { startBattle(); return; }
  if (mode === "menu" && selected) {
    if (k === "1" && foesInRange(state, selected).length) { mode = "target"; targetKind = "attack"; }
    if (k === "2") await useAbility(selected);
    if (k === "3") { log(`${selected.name} holds position.`); await finishActivation(selected); }
  }
});

// --- drawing ---------------------------------------------------------------

function text(str, x, y, { size = 16, colour = "#e8dcc4", align = "left", weight = "", font = "Georgia, serif" } = {}) {
  ctx.fillStyle = colour;
  ctx.font = `${weight} ${size}px ${font}`.trim();
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.fillText(str, x, y);
}

function panelBox(x, y, w, h, fill = "rgba(34,26,18,.94)") {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 12);
  ctx.fill();
  ctx.strokeStyle = "#5a4630";
  ctx.lineWidth = 1.6;
  ctx.stroke();
}

function addButton(x, y, w, h, label, action, { disabled = false, accent = false, size = 16 } = {}) {
  buttons.push({ x, y, w, h, action, disabled });
  ctx.fillStyle = disabled ? "rgba(70,58,44,.5)" : accent ? "#8a5a24" : "rgba(84,64,40,.92)";
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, 9);
  ctx.fill();
  ctx.strokeStyle = disabled ? "#4a3d2c" : accent ? "#e0aa54" : "#a8834f";
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(label, x + w / 2, y + h / 2 + size * 0.36, {
    size, align: "center", weight: "bold", colour: disabled ? "#8d7f68" : "#ffe9c4",
  });
}

function hpBar(x, y, w, unit, h = 7) {
  const frac = Math.max(0, unit.hp / unit.maxHp);
  ctx.fillStyle = "rgba(12,9,6,.78)";
  ctx.beginPath(); ctx.roundRect(x - 1, y - 1, w + 2, h + 2, 3); ctx.fill();
  ctx.fillStyle = frac > 0.5 ? "#7fc24f" : frac > 0.25 ? "#e0aa3c" : "#e0523c";
  if (frac > 0) { ctx.beginPath(); ctx.roundRect(x, y, w * frac, h, 2.5); ctx.fill(); }
}

function drawBoard(time) {
  // Dusk vignette behind the pass.
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, "#2b2118");
  bg.addColorStop(0.55, "#201913");
  bg.addColorStop(1, "#171310");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  ctx.save();
  if (shake > 0) {
    ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    shake *= 0.86;
    if (shake < 0.4) shake = 0;
  }
  // Board frame.
  ctx.fillStyle = "#120d09";
  ctx.beginPath(); ctx.roundRect(OX - 8, OY - 8, COLS * TILE + 16, ROWS * TILE + 16, 14); ctx.fill();
  ctx.strokeStyle = "#6e5230";
  ctx.lineWidth = 2.4;
  ctx.stroke();

  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    paintTile(ctx, MAP[y][x], OX + x * TILE, OY + y * TILE, TILE, x, y, time);
  }
  drawHighlights(time);
  drawUnits(time);
  drawEffects();
  ctx.restore();
}

function tileWash(x, y, fill, stroke = null) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(OX + x * TILE + 2.5, OY + y * TILE + 2.5, TILE - 5, TILE - 5, 8);
  ctx.fill();
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}

function drawHighlights(time) {
  const pulse = 0.5 + Math.sin(time / 280) * 0.14;
  if (selected && (mode === "selected" || mode === "swift") && reach) {
    for (const tile of reach.values()) {
      if (tile.x === selected.x && tile.y === selected.y) continue;
      tileWash(tile.x, tile.y, `rgba(56,140,255,${0.36 + pulse * 0.18})`, "rgba(160,210,255,.85)");
    }
    // Path preview to the hovered road tile.
    if (reach.has(key(hover.x, hover.y))) {
      ctx.strokeStyle = "rgba(255,240,200,.95)";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.beginPath();
      pathTo(reach, hover.x, hover.y).forEach((p, i) => {
        const c = tileCenter(p.x, p.y);
        if (i === 0) ctx.moveTo(c.px, c.py); else ctx.lineTo(c.px, c.py);
      });
      ctx.stroke();
    }
  }
  if (selected && (mode === "selected" || mode === "menu")) {
    // Red reach from where the warden stands, so range is never a guess.
    for (const t of strikeTiles(selected)) {
      const foe = unitAt(state, t.x, t.y);
      tileWash(t.x, t.y, foe?.side === "ash" ? `rgba(255,60,40,${0.42 + pulse * 0.22})` : "rgba(255,70,50,.17)",
        foe?.side === "ash" ? "rgba(255,170,140,.9)" : null);
    }
  }
  if (selected && mode === "target") {
    const range = targetKind === "volley" ? [2, 4] : targetKind === "mend" ? [0, 2] : targetKind === "nova" ? [1, 2] : selected.range;
    for (const t of strikeTiles(selected, range)) {
      const valid = validTargetTile(t.x, t.y);
      tileWash(t.x, t.y, valid ? `rgba(255,190,60,${0.3 + pulse * 0.22})` : "rgba(255,120,60,.12)",
        valid ? "rgba(255,220,140,.9)" : null);
    }
    if (targetKind === "nova" && validTargetTile(hover.x, hover.y)) {
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const x = hover.x + dx, y = hover.y + dy;
        if (x >= 0 && y >= 0 && x < COLS && y < ROWS) {
          tileWash(x, y, "rgba(255,90,40,.42)", "rgba(255,170,90,.95)");
        }
      }
    }
  }
  // Cursor / hover frame.
  const focus = mode === "idle" ? hover : cursor;
  if (focus.x >= 0 && focus.y >= 0 && focus.x < COLS && focus.y < ROWS) {
    ctx.strokeStyle = "#ffe9a8";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.roundRect(OX + focus.x * TILE + 2, OY + focus.y * TILE + 2, TILE - 4, TILE - 4, 9);
    ctx.stroke();
  }
  if (selected) {
    const c = tileCenter(selected.x, selected.y);
    ctx.strokeStyle = `rgba(94,234,212,${0.65 + pulse * 0.35})`;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.ellipse(c.px, c.py + 24, 26, 9, 0, 0, 7);
    ctx.stroke();
  }
}

function drawUnits(time) {
  const ordered = [...state.units].sort((a, b) => a.y - b.y);
  for (const unit of ordered) {
    if (!unit.alive && !(unit._fade > 0)) continue;
    const gx = unit._px ?? unit.x, gy = unit._py ?? unit.y;
    const px = OX + gx * TILE + TILE / 2, py = OY + gy * TILE + TILE / 2 + 6;
    ctx.save();
    if (unit._fade > 0) { ctx.globalAlpha = Math.max(0, unit._fade); unit._fade -= 0.03; }
    paintUnit(ctx, unit, px, py, TILE, {
      time, pose: unit._pose ?? 0,
      dimmed: unit.side === "warden" && unit.acted && state.phase === "warden" && !state.over,
    });
    ctx.restore();
    if (unit.alive) {
      hpBar(px - 22, py + 28, 44, unit);
      text(`${unit.hp}`, px + 27, py + 36, { size: 12.5, weight: "bold", colour: "#fff3d6" });
      if (unit.boss) text("★", px - 30, py - 30, { size: 17, colour: "#ffb35c" });
      if (unit.side === "warden" && unit.acted && !state.over) {
        text("✓", px + 16, py - 26, { size: 17, weight: "bold", colour: "#a8e063" });
      }
    }
  }
}

function drawEffects() {
  for (const p of projectiles) {
    const x = p.x + (p.tx - p.x) * p.t;
    const y = p.y + (p.ty - p.y) * p.t - Math.sin(p.t * Math.PI) * 46;
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(x, y, 4.4, 0, 7); ctx.fill();
    ctx.strokeStyle = "rgba(255,233,168,.55)";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(x - (p.tx - p.x) * 0.05, y - (p.ty - p.y) * 0.05 + 6);
    ctx.lineTo(x, y);
    ctx.stroke();
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    p.x += p.vx; p.y += p.vy; p.vy += 0.07; p.life -= p.decay;
    if (p.life <= 0) { particles.splice(i, 1); continue; }
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.colour;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * p.life + 0.6, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
  for (let i = floaters.length - 1; i >= 0; i--) {
    const f = floaters[i];
    f.y -= 0.85; f.life -= 0.016;
    if (f.life <= 0) { floaters.splice(i, 1); continue; }
    ctx.globalAlpha = Math.min(1, f.life * 1.6);
    text(f.text, f.x, f.y, {
      size: f.big ? 27 : 19, weight: "bold", align: "center", colour: f.colour,
    });
  }
  ctx.globalAlpha = 1;
}

// The turn order, worn across the top: wardens in teal, the ash-host in
// ember, each chip dimming as its owner spends the round.
function drawRibbon() {
  panelBox(16, 12, W - 32, 80, "rgba(28,21,15,.96)");
  text("CINDERWARD", 36, 46, { size: 27, weight: "bold", colour: "#ffd98a" });
  text(state ? `Round ${state.round} · ${state.phase === "warden" ? "Wardens to move" : "Ash-host moving"} · ${DIFFICULTIES[difficulty].name}` : "",
    36, 72, { size: 15, colour: "#c9b48c" });

  const chips = state.units;
  const chipW = 46, startX = 330;
  chips.forEach((unit, i) => {
    const x = startX + i * (chipW + 7), y = 22;
    const spent = unit.side === "warden" ? unit.acted : state.phase === "ash";
    ctx.save();
    if (!unit.alive) ctx.globalAlpha = 0.32;
    else if (spent && !state.over) ctx.globalAlpha = 0.55;
    ctx.fillStyle = unit.side === "warden" ? "rgba(23,58,56,.9)" : "rgba(66,32,20,.9)";
    ctx.beginPath(); ctx.roundRect(x, y, chipW, 58, 9); ctx.fill();
    ctx.strokeStyle = selected === unit ? "#5eead4" : unit.side === "warden" ? "#2e7d74" : "#a34a24";
    ctx.lineWidth = selected === unit ? 2.6 : 1.4;
    ctx.stroke();
    paintUnit(ctx, unit, x + chipW / 2, y + 30, 44, { portrait: true });
    hpBar(x + 5, y + 49, chipW - 10, unit, 5);
    ctx.restore();
    if (!unit.alive) text("✕", x + chipW / 2, y + 40, { size: 24, weight: "bold", align: "center", colour: "#e0523c" });
  });

  addButton(W - 196, 26, 78, 52, isMuted() ? "Muted" : "Sound", () => setMuted(!isMuted()), { size: 15 });
  addButton(W - 108, 26, 78, 52, "? Help", () => { helpOpen = !helpOpen; }, { size: 15 });
}

function unitCard(unit, x, y, w) {
  panelBox(x, y, w, 148, unit.side === "warden" ? "rgba(22,44,44,.95)" : "rgba(52,28,18,.95)");
  paintUnit(ctx, unit, x + 52, y + 74, 104, { portrait: true, time: performance.now() });
  text(unit.name, x + 104, y + 36, { size: 23, weight: "bold", colour: "#ffe9c4" });
  text(unit.title ?? (unit.boss ? "Lord of the Ash-Host" : "Of the ash-host"), x + 104, y + 58, { size: 14.5, colour: "#c9b48c" });
  hpBar(x + 104, y + 68, 190, unit, 11);
  text(`${unit.hp} / ${unit.maxHp} HP`, x + 304, y + 79, { size: 15, weight: "bold" });
  const range = unit.range[0] === unit.range[1] ? `${unit.range[0]}` : `${unit.range[0]}–${unit.range[1]}`;
  text(`ATK ${unit.atk}  DEF ${unit.def}  MOV ${unit.mov}  RNG ${range}  CRIT ${unit.crit}%`,
    x + 104, y + 104, { size: 15, weight: "bold", colour: "#e8dcc4" });
  if (unit.ability) {
    const ready = unit.cdLeft <= 0;
    text(`${unit.ability.name}${ready ? " — ready" : ` — ${unit.cdLeft} round${unit.cdLeft > 1 ? "s" : ""}`}`,
      x + 104, y + 128, { size: 15, colour: ready ? "#a8e063" : "#9a8a6d", weight: "bold" });
  } else if (unit.boss) {
    text("Cleaves when wardens crowd him. Range 1–2.", x + 104, y + 128, { size: 15, colour: "#ffb35c" });
  } else if (unit.ghost) {
    text("Drifts over forest and hill; hard to hit.", x + 104, y + 128, { size: 15, colour: "#cfd8ff" });
  }
  return y + 148;
}

function forecastBox(attacker, defender, atkBonus = 0) {
  const f = forecast(state, attacker, defender, { atkBonus });
  const x = PANEL_X, y = 560, w = PANEL_W;
  panelBox(x, y, w, 92, "rgba(58,30,16,.97)");
  text(`${attacker.name} → ${defender.name}`, x + 18, y + 30, { size: 18, weight: "bold", colour: "#ffd98a" });
  text(`${f.damage} dmg · ${f.hit}% hit · ${f.crit}% crit${f.kills ? " · LETHAL" : ""}`,
    x + 18, y + 56, { size: 17, weight: "bold", colour: f.kills ? "#ff8a6b" : "#ffe9c4" });
  text(f.counter
    ? `Counter: ${f.counter.damage} dmg at ${f.counter.hit}% if ${defender.name} stands`
    : "No counter-blow from there",
    x + 18, y + 80, { size: 14.5, colour: "#c9b48c" });
}

function drawPanel(time) {
  const x = PANEL_X, w = PANEL_W;
  let y = OY;
  const hovered = (hover.x >= 0 && hover.y >= 0 && hover.x < COLS && hover.y < ROWS)
    ? unitAt(state, hover.x, hover.y) : null;
  const focusUnit = hovered ?? selected;

  if (focusUnit) y = unitCard(focusUnit, x, y, w) + 12;
  else {
    panelBox(x, y, w, 92);
    text("The lantern shrine", x + 18, y + 34, { size: 20, weight: "bold", colour: "#ffd98a" });
    wrapText(OBJECTIVE, x + 18, y + 60, w - 36, 16, "#e8dcc4");
    y += 104;
  }

  // Ground under the cursor.
  if (hover.x >= 0 && hover.y >= 0 && hover.x < COLS && hover.y < ROWS) {
    const t = terrainAt(hover.x, hover.y);
    panelBox(x, y, w, 64, "rgba(34,30,20,.94)");
    text(t.name, x + 18, y + 27, { size: 16.5, weight: "bold", colour: "#ffe9c4" });
    wrapText(t.blurb, x + 18, y + 49, w - 36, 13.5, "#c9b48c");
    y += 76;
  }

  // Commands for the selected warden.
  if (selected && !busy && !state.over && state.phase === "warden") {
    if (mode === "selected") {
      panelBox(x, y, w, 76, "rgba(22,44,44,.95)");
      text(`${selected.name}: blue tiles are the road.`, x + 18, y + 30, { size: 16, weight: "bold" });
      text("Click a tile to move, a red foe to strike now,", x + 18, y + 52, { size: 14.5, colour: "#c9b48c" });
      text(`or click ${selected.name} again to act in place.`, x + 18, y + 70, { size: 14.5, colour: "#c9b48c" });
      y += 88;
    } else if (mode === "menu") {
      const foes = foesInRange(state, selected);
      addButton(x, y, 128, 54, `⚔ Attack`, () => { mode = "target"; targetKind = "attack"; },
        { disabled: foes.length === 0, accent: foes.length > 0, size: 16 });
      addButton(x + 138, y, 152, 54, `✦ ${selected.ability.name}`, () => useAbility(selected),
        { disabled: selected.cdLeft > 0, size: 15 });
      addButton(x + 300, y, 100, 54, "Wait", async () => {
        log(`${selected.name} holds position.`);
        await finishActivation(selected);
      }, { size: 16 });
      y += 66;
      text(selected.ability.blurb, x + 4, y + 16, { size: 14, colour: "#c9b48c" });
      y += 30;
      if (selected.moved) {
        addButton(x, y, 180, 42, "↩ Undo move", () => undoMove(), { size: 15 });
        y += 54;
      }
    } else if (mode === "target") {
      const hints = {
        attack: "Choose a foe in the red reach.",
        volley: "Skyfall Volley: pick a foe at range 2–4 (+3 ATK).",
        nova: "Ember Nova: pick the centre tile. All in 3×3 burn.",
        mend: "Mend: pick a wounded warden within 2 tiles.",
      };
      panelBox(x, y, w, 58, "rgba(58,44,16,.96)");
      wrapText(hints[targetKind] ?? "", x + 18, y + 26, w - 36, 15.5, "#ffe9c4");
      y += 70;
      addButton(x, y, 150, 42, "↩ Back", () => { mode = "menu"; targetKind = null; }, { size: 15 });
      y += 54;
    } else if (mode === "swift") {
      panelBox(x, y, w, 58, "rgba(22,44,44,.95)");
      wrapText("Swiftstep: Wren moves again, ignoring terrain. Click the tile.", x + 18, y + 26, w - 36, 15.5, "#ffe9c4");
      y += 70;
    }
  }

  // Forecast while aiming, or while hovering a foe the selected warden
  // could strike from here.
  const aimTarget = hovered?.side === "ash" ? hovered : null;
  if (selected && aimTarget && !busy) {
    if (mode === "target" && validTargetTile(hover.x, hover.y) && targetKind !== "nova" && targetKind !== "mend") {
      forecastBox(selected, aimTarget, targetKind === "volley" ? 3 : 0);
    } else if ((mode === "selected" || mode === "menu") && foesInRange(state, selected).includes(aimTarget)) {
      forecastBox(selected, aimTarget);
    }
  }

  // The chronicle, sharing its box with the forecast above when aiming.
  const aiming = selected && aimTarget && !busy && (
    (mode === "target" && validTargetTile(hover.x, hover.y) && targetKind !== "nova" && targetKind !== "mend") ||
    ((mode === "selected" || mode === "menu") && foesInRange(state, selected).includes(aimTarget)));
  if (!aiming) {
    const logY = 560;
    panelBox(x, logY, w, 92, "rgba(24,19,14,.92)");
    text("Chronicle", x + 16, logY + 24, { size: 13, weight: "bold", colour: "#a8834f" });
    const lines = state.log.slice(-3);
    lines.forEach((line, i) => {
      text(truncate(line, 54), x + 16, logY + 46 + i * 17, { size: 13.5, colour: i === lines.length - 1 ? "#e8dcc4" : "#9a8a6d" });
    });
  }

  const readyCount = sideUnits(state, "warden").filter((u) => !u.acted).length;
  addButton(x, 724 - 52, w, 44,
    state.over ? "Battle decided" : busy ? "The ash-host moves…" : `End turn — ${readyCount} warden${readyCount === 1 ? "" : "s"} ready  (Space)`,
    async () => { if (!busy && !state.over) { deselect(); await enemyPhase(); } },
    { disabled: busy || !!state.over || state.phase !== "warden", accent: readyCount === 0 && !busy, size: 16 });
}

function truncate(str, max) {
  return str.length > max ? str.slice(0, max - 1) + "…" : str;
}

function wrapText(str, x, y, maxWidth, size, colour) {
  ctx.font = `${size}px Georgia, serif`;
  const words = str.split(" ");
  let line = "", ly = y;
  for (const word of words) {
    const trial = line ? line + " " + word : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      text(line, x, ly, { size, colour });
      line = word;
      ly += size + 5;
    } else line = trial;
  }
  if (line) text(line, x, ly, { size, colour });
  return ly;
}

function drawBanner(time) {
  if (!banner || time > banner.until) return;
  const remain = banner.until - time;
  const alpha = Math.min(1, remain / 350, (1500 - remain) / 220 + 0.2);
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = "rgba(16,12,8,.72)";
  ctx.fillRect(0, 330, W, 118);
  ctx.strokeStyle = "rgba(224,170,84,.8)";
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(0, 330); ctx.lineTo(W, 330); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(0, 448); ctx.lineTo(W, 448); ctx.stroke();
  text(banner.text, W / 2, 392, { size: 52, weight: "bold", align: "center", colour: "#ffd98a" });
  if (banner.sub) text(banner.sub, W / 2, 426, { size: 19, align: "center", colour: "#e8dcc4" });
  ctx.restore();
}

function drawHelp() {
  ctx.fillStyle = "rgba(10,8,6,.78)";
  ctx.fillRect(0, 0, W, H);
  panelBox(300, 96, 680, 568, "rgba(34,26,18,.98)");
  text("How the stand is fought", 640, 152, { size: 32, weight: "bold", align: "center", colour: "#ffd98a" });
  const lines = [
    ["Goal", "Defeat all eight of the ash-host. If every warden falls, the lantern goes out."],
    ["Your turn", "Click a warden: blue tiles are where they can walk, red tiles are their reach."],
    ["", "Move, then Attack, use their ✦ ability, or Wait. Right-click undoes a move."],
    ["Forecast", "Hover a foe you can strike: damage, hit chance, crit, and the counter-blow."],
    ["Ground", "Pinewood +2 DEF and evasion. Hills hit harder from above. The shrine mends 5 HP."],
    ["Abilities", "Bram cleaves · Wren swiftsteps · Sella volleys · Orin novas · Mira mends."],
    ["Keys", "Arrows/WASD cursor · Enter confirm · Tab next warden · Space end turn"],
    ["", "1/2/3 commands · Esc back · R restart · M mute · H this help"],
    ["The host", "Husks rush, spitters keep distance, the wraith drifts over rough ground,"],
    ["", "the brute soaks blows, and the Ashlord cleaves a crowd. Watch the bridge."],
  ];
  let y = 196;
  for (const [label, body] of lines) {
    if (label) text(label, 348, y, { size: 16.5, weight: "bold", colour: "#a8e063" });
    text(body, 470, y, { size: 16.5 });
    y += 34;
  }
  addButton(540, 592, 200, 50, "Back to the pass", () => { helpOpen = false; }, { accent: true });
}

function drawEndOverlay() {
  const won = state.over === "victory";
  ctx.fillStyle = "rgba(10,8,6,.66)";
  ctx.fillRect(0, 0, W, H);
  panelBox(340, 150, 600, 460, "rgba(34,26,18,.98)");
  text(won ? "THE LANTERN STILL BURNS" : "THE LANTERN GOES OUT", 640, 222,
    { size: 34, weight: "bold", align: "center", colour: won ? "#ffd98a" : "#ff8a6b" });
  if (won) {
    text(rank(state), 640, 330, { size: 96, weight: "bold", align: "center", colour: "#a8e063" });
    text("rank of the stand", 640, 360, { size: 16, align: "center", colour: "#c9b48c" });
  }
  const survivors = sideUnits(state, "warden").length;
  const rows = [
    ["Rounds held", `${state.round}`],
    ["Wardens standing", `${survivors} of 5`],
    ["Ash-host slain", `${state.stats.slain} of 8`],
    ["Damage dealt / taken", `${state.stats.dealt} / ${state.stats.taken}`],
    ["Mending done", `${state.stats.healed} HP`],
  ];
  let y = won ? 402 : 300;
  for (const [label, value] of rows) {
    text(label, 440, y, { size: 17, colour: "#c9b48c" });
    text(value, 840, y, { size: 17, weight: "bold", align: "right" });
    y += 30;
  }
  addButton(420, 536, 200, 52, "Stand again (R)", () => startBattle(), { accent: true });
  addButton(660, 536, 200, 52, "Title screen", () => { screen = "title"; });
}

// --- title screen ------------------------------------------------------------

function drawTitle(time) {
  // Dusk over the pass: layered ridges, a river of light, the shrine.
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#1d2438");
  sky.addColorStop(0.45, "#4a3040");
  sky.addColorStop(0.72, "#8a5230");
  sky.addColorStop(1, "#241a12");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // Early stars and a low moon.
  for (let i = 0; i < 90; i++) {
    const sx = (i * 173) % W, sy = (i * 97) % 300;
    ctx.globalAlpha = 0.25 + ((i * 31) % 10) / 16;
    ctx.fillStyle = "#ffe9c4";
    ctx.fillRect(sx, sy, 2, 2);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#f4e3bc";
  ctx.beginPath(); ctx.arc(1120, 108, 34, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(74,48,64,.55)";
  ctx.beginPath(); ctx.arc(1106, 98, 30, 0, 7); ctx.fill();

  const ridge = (base, amp, colour, seedOff) => {
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 40) {
      ctx.lineTo(x, base + Math.sin((x + seedOff) / 190) * amp + Math.sin((x + seedOff) / 67) * amp * 0.35);
    }
    ctx.lineTo(W, H);
    ctx.closePath();
    ctx.fill();
  };
  ridge(430, 54, "#33262e", 0);
  ridge(510, 44, "#261c20", 300);
  ridge(610, 34, "#1a140f", 700);

  // The shrine on its shoulder of hill, lantern lit, behind the company.
  paintTile(ctx, "S", 592, 356, 96, 5, 4, time, { bare: true });
  // Pines flanking the road.
  for (const [px, py, s] of [[96, 520, 130], [196, 584, 104], [1010, 540, 122], [1106, 606, 100], [392, 612, 88], [796, 618, 84]]) {
    paintTile(ctx, "F", px, py, s, Math.floor(px / 68), Math.floor(py / 68), time, { bare: true });
  }
  // Drifting embers from the east.
  for (let i = 0; i < 46; i++) {
    const ex = (i * 211 + time / 26) % (W + 60) - 30;
    const ey = 180 + ((i * 83) % 420) + Math.sin(time / 700 + i) * 12;
    ctx.globalAlpha = 0.35 + ((i * 13) % 10) / 18;
    ctx.fillStyle = i % 3 ? "#ffb35c" : "#ff7a3c";
    ctx.beginPath(); ctx.arc(ex, ey, 1.8 + (i % 3), 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;

  text("CINDERWARD", W / 2, 168, { size: 92, weight: "bold", align: "center", colour: "#ffd98a" });
  text("a turn-based tactics stand at the lantern shrine", W / 2, 208,
    { size: 21, align: "center", colour: "#e8dcc4" });
  wrapText("Five wardens. One bridge. Eight things made of ash coming over the east ridge, " +
    "and the lantern that must not go out. Move on blue ground, strike in red reach, " +
    "and spend each ability like it matters — it does.",
    340, 252, 600, 17, "#d8c9a8");

  // The company, shoulder to shoulder.
  const preview = newBattle({ difficulty, seed: 1 });
  preview.units.filter((u) => u.side === "warden").forEach((unit, i) => {
    paintUnit(ctx, unit, 432 + i * 104, 446, 104, { portrait: true, time: time + i * 300 });
    text(unit.name, 432 + i * 104, 504, { size: 16, weight: "bold", align: "center", colour: "#ffe9c4" });
  });

  // Difficulty cards.
  const keys = ["story", "standard", "hard"];
  keys.forEach((id, i) => {
    const x = 290 + i * 240, y = 566, w = 220, h = 86;
    const chosen = difficulty === id;
    panelBox(x, y, w, h, chosen ? "rgba(90,62,26,.97)" : "rgba(34,26,18,.92)");
    if (chosen) { ctx.strokeStyle = "#e0aa54"; ctx.lineWidth = 2.6; ctx.beginPath(); ctx.roundRect(x, y, w, h, 12); ctx.stroke(); }
    text(`${i + 1} · ${DIFFICULTIES[id].name}`, x + w / 2, y + 34,
      { size: 20, weight: "bold", align: "center", colour: chosen ? "#ffd98a" : "#e8dcc4" });
    const best = localStorage.getItem("cinderward-best-" + id);
    text(best ? `best rank ${best}` : DIFFICULTIES[id].blurb, x + w / 2, y + 62,
      { size: 13.5, align: "center", colour: "#c9b48c" });
    buttons.push({ x, y, w, h, action: () => { difficulty = id; sfx.select(); } });
  });

  addButton(490, 672, 300, 58, "⚔  Hold the shrine  (Enter)", () => startBattle(), { accent: true, size: 19 });
  text("Mouse or keyboard · H for help · M to mute", W / 2, 752, { size: 14, align: "center", colour: "#9a8a6d" });
}

// --- screenshot staging ------------------------------------------------------
// ?shot=title|play|clash|end poses the real game mid-deed for the entry's
// screenshots: same code, same rules, a battle arranged at a good moment.

function stageShot(name) {
  if (name === "title") { screen = "title"; return; }
  startBattle("standard", seedParam);
  banner = null;
  const byId = (id) => state.units.find((u) => u.id === id);
  const place = (id, x, y, hp) => { const u = byId(id); u.x = x; u.y = y; if (hp != null) u.hp = hp; return u; };

  if (name === "play") {
    state.round = 3;
    place("bram", 5, 4, 28); place("wren", 4, 2, 25); place("sella", 3, 5, 23);
    place("orin", 2, 6, 17); place("mira", 3, 4, 24);
    place("husk1", 7, 4, 12); place("husk2", 8, 6, 9); place("husk3", 9, 7, 20);
    place("spit1", 9, 2, 16); place("spit2", 10, 6, 11); place("wraith", 5, 6, 18);
    place("brute", 8, 4, 31); place("ashlord", 10, 4, 46);
    byId("bram").acted = true;
    state.log = [
      "Bram holds the shrine steps, shield up.",
      "The Pale Wraith drifts over the pines toward Sella!",
      "— Round 3. The wardens move.",
    ];
    selectUnit(byId("sella"));
    hover = { x: 5, y: 6 };
    cursor = { x: 5, y: 6 };
  } else if (name === "clash") {
    state.round = 4;
    place("bram", 6, 4, 24); place("wren", 5, 3, 19); place("sella", 3, 6, 23);
    place("orin", 5, 5, 21); place("mira", 4, 4, 24);
    place("husk1", 7, 4, 14); place("husk2", 7, 5, 20); place("husk3", 8, 7, 8);
    place("spit1", 9, 2, 16); place("spit2", 10, 6, 16); place("wraith", 7, 3, 13);
    place("brute", 8, 4, 27); place("ashlord", 10, 4, 46);
    state.log = [
      "The host crowds the bridge — too close together.",
      "Orin raises his staff. \"Ash remembers being fire.\"",
    ];
    selectUnit(byId("orin"));
    mode = "target";
    targetKind = "nova";
    hover = { x: 7, y: 4 };
    cursor = { x: 7, y: 4 };
    const c = tileCenter(7, 4);
    burst(c.px, c.py - 12, "#ff8a4a", 34, 3.6);
    burst(c.px, c.py - 12, "#ffd23c", 18, 2.4);
    for (const p of particles) p.decay = 0.0035; // embers linger for the portrait
  } else if (name === "end") {
    state.round = 6;
    place("bram", 8, 4, 26); place("wren", 9, 3, 18); place("sella", 7, 6, 23);
    place("orin", 7, 5, 15); place("mira", 8, 5, 24);
    for (const u of state.units.filter((u) => u.side === "ash")) { u.hp = 0; u.alive = false; }
    state.stats = { dealt: 168, taken: 54, healed: 28, fallen: 0, slain: 8 };
    state.over = "victory";
    state.log = ["The Ashlord breaks apart like a kicked campfire.", "The lantern still burns."];
  }
}

// --- main loop ---------------------------------------------------------------

function frame(time) {
  buttons = [];
  if (screen === "title") {
    drawTitle(time);
  } else {
    drawBoard(time);
    drawRibbon();
    drawPanel(time);
    drawBanner(time);
    if (state.over && !banner) drawEndOverlay();
    else if (state.over && time > banner.until) drawEndOverlay();
  }
  if (helpOpen) drawHelp();
  requestAnimationFrame(frame);
}

if (shot) {
  document.getElementById("fallback").style.display = "none";
  document.getElementById("stage").style.padding = "6px";
  stageShot(shot);
}
canvas.focus();
requestAnimationFrame(frame);

// A small handle for play-testing from the console or a headless browser.
window.__cinderward = {
  get state() { return state; },
  get screen() { return screen; },
  startBattle, enemyPhase, selectUnit, boardClick,
};
