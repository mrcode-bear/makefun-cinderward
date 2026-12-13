// Cinderward engine: every rule of the stand, with no DOM in sight.
// The browser shell animates what this module decides, and the headless
// play-test drives whole battles through the same functions.

import { COLS, ROWS, MAP, TERRAIN, WARDENS, ASH_HOST, DIFFICULTIES } from "./data.js";

// A small seeded generator so a battle can be replayed exactly: the same
// seed walks the same road, which the screenshots and tests rely on.
export function makeRng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return function rng() {
    s ^= s << 13; s >>>= 0;
    s ^= s >> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const key = (x, y) => x + "," + y;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < COLS && y < ROWS;
export const terrainAt = (x, y) => TERRAIN[MAP[y][x]];
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

export function newBattle({ difficulty = "standard", seed = 1 } = {}) {
  const diff = DIFFICULTIES[difficulty] ?? DIFFICULTIES.standard;
  const units = [];
  for (const w of WARDENS) {
    units.push({ ...w, side: "warden", maxHp: w.hp, acted: false, moved: false, cdLeft: 0, alive: true });
  }
  for (const e of ASH_HOST) {
    const hp = Math.round(e.hp * diff.enemyHp);
    units.push({
      ...e, side: "ash", maxHp: hp, hp, atk: Math.max(1, e.atk + diff.enemyAtk),
      acted: false, moved: false, cdLeft: 0, alive: true,
    });
  }
  return {
    difficulty, seed, rng: makeRng(seed), units,
    round: 1, phase: "warden", over: null, // null | "victory" | "defeat"
    log: ["The ash-host comes over the east ridge. Hold the shrine."],
    stats: { dealt: 0, taken: 0, healed: 0, fallen: 0, slain: 0 },
  };
}

export const unitAt = (state, x, y) =>
  state.units.find((u) => u.alive && u.x === x && u.y === y) ?? null;
export const sideUnits = (state, side) => state.units.filter((u) => u.alive && u.side === side);

// Dijkstra over terrain costs. Enemies block the road entirely; allies can
// be passed through but not stopped on. The wraith and a swiftstepping
// scout pay 1 for every tile, forest and hill alike.
export function reachable(state, unit, { ignoreTerrain = false } = {}) {
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, from: null }]]);
  const queue = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    if (cur.cost > best.get(key(cur.x, cur.y)).cost) continue;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inBounds(x, y)) continue;
      const t = terrainAt(x, y);
      if (!isFinite(t.cost)) continue;
      const occupant = unitAt(state, x, y);
      if (occupant && occupant.side !== unit.side) continue;
      const step = ignoreTerrain || unit.ghost ? 1 : t.cost;
      const cost = cur.cost + step;
      if (cost > unit.mov) continue;
      const k = key(x, y);
      if (!best.has(k) || cost < best.get(k).cost) {
        best.set(k, { x, y, cost, from: key(cur.x, cur.y) });
        queue.push({ x, y, cost });
      }
    }
  }
  // Tiles somebody already stands on are roads, not destinations.
  for (const [k, tile] of [...best]) {
    const occupant = unitAt(state, tile.x, tile.y);
    if (occupant && occupant !== unit) best.delete(k);
  }
  return best;
}

export function pathTo(reach, x, y) {
  const path = [];
  let k = key(x, y);
  while (k) {
    const tile = reach.get(k);
    if (!tile) return [];
    path.unshift({ x: tile.x, y: tile.y });
    k = tile.from;
  }
  return path;
}

// Every tile a unit could strike from where it stands, and the foes on them.
export function strikeTiles(unit, range = unit.range) {
  const tiles = [];
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
    const d = Math.abs(x - unit.x) + Math.abs(y - unit.y);
    if (d >= range[0] && d <= range[1]) tiles.push({ x, y });
  }
  return tiles;
}
export const foesInRange = (state, unit, range = unit.range) =>
  strikeTiles(unit, range).map((t) => unitAt(state, t.x, t.y))
    .filter((u) => u && u.side !== unit.side);

// The honest numbers behind a strike, shown before the player commits:
// damage after armour and ground, the chance it lands, the chance it
// bites deep, and what comes back if the target survives in reach.
export function forecast(state, attacker, defender, { atkBonus = 0 } = {}) {
  const aGround = MAP[attacker.y][attacker.x];
  const dTerr = terrainAt(defender.x, defender.y);
  const hillBonus = aGround === "H" ? 1 : 0;
  const damage = Math.max(1, attacker.atk + atkBonus + hillBonus - defender.def - dTerr.def);
  const hit = Math.max(40, Math.min(98, 88 + (aGround === "H" ? 10 : 0) - dTerr.evade - (defender.ghost ? 15 : 0)));
  const crit = attacker.crit;
  let counter = null;
  const d = dist(attacker, defender);
  if (d >= defender.range[0] && d <= defender.range[1] && damage < defender.hp) {
    const back = Math.max(1, Math.round((defender.atk - attacker.def - terrainAt(attacker.x, attacker.y).def) * 0.7));
    counter = { damage: back, hit: Math.max(40, Math.min(98, 88 - terrainAt(attacker.x, attacker.y).evade)) };
  }
  return { damage, hit, crit, counter, kills: damage >= defender.hp };
}

// One strike, rolled. Returns what happened so the shell can animate it
// and the log can tell it; mutates hit points and the battle's tallies.
export function strike(state, attacker, defender, { atkBonus = 0, counterBlow = false } = {}) {
  const f = forecast(state, attacker, defender, { atkBonus });
  const hitChance = counterBlow ? Math.max(40, f.hit - 5) : f.hit;
  if (state.rng() * 100 >= hitChance) {
    return { attacker, defender, hit: false, crit: false, damage: 0, died: false };
  }
  const crit = state.rng() * 100 < f.crit;
  let damage = crit ? Math.round(f.damage * 1.5) : f.damage;
  if (counterBlow) damage = Math.max(1, Math.round(damage * 0.7));
  defender.hp = Math.max(0, defender.hp - damage);
  if (attacker.side === "warden") state.stats.dealt += damage; else state.stats.taken += damage;
  const died = defender.hp <= 0 && defender.alive;
  if (died) {
    defender.alive = false;
    if (defender.side === "ash") state.stats.slain++; else state.stats.fallen++;
  }
  return { attacker, defender, hit: true, crit, damage, died };
}

export function heal(state, healer, target, amount) {
  const mended = Math.min(amount, target.maxHp - target.hp);
  target.hp += mended;
  if (healer.side === "warden") state.stats.healed += mended;
  return mended;
}

export function checkEnd(state) {
  if (sideUnits(state, "ash").length === 0) state.over = "victory";
  else if (sideUnits(state, "warden").length === 0) state.over = "defeat";
  return state.over;
}

// S for a swift stand with everyone breathing; the lantern grades kindly
// but not blindly.
export function rank(state) {
  const survivors = sideUnits(state, "warden").length;
  const hpLeft = sideUnits(state, "warden").reduce((n, u) => n + u.hp / u.maxHp, 0);
  const score = survivors * 22 + hpLeft * 8 - Math.max(0, state.round - 6) * 4;
  if (state.over !== "victory") return "—";
  if (score >= 128) return "S";
  if (score >= 104) return "A";
  if (score >= 80) return "B";
  if (score >= 54) return "C";
  return "D";
}

// --- The ash-host's mind -------------------------------------------------
// Each enemy, in turn: if it can strike from where it stands it picks the
// best bargain (a kill first, then the frailest warden, preferring ground
// that keeps it alive). Otherwise it walks the cheapest road toward the
// nearest warden — spitters keep their distance, the wraith drifts over
// pine and hill, and the Ashlord cleaves when wardens crowd him.
export function planEnemyTurn(state, enemy) {
  const wardens = sideUnits(state, "warden");
  if (!wardens.length) return { path: [], action: null };

  const strikeFrom = (x, y) => {
    const ghost = { ...enemy, x, y };
    return foesInRange(state, ghost);
  };
  const bargain = (target, fromX, fromY) => {
    const f = forecast(state, { ...enemy, x: fromX, y: fromY }, target);
    let score = f.damage * (f.hit / 100) + (f.kills ? 60 : 0) - (f.counter ? f.counter.damage * 0.7 : 0);
    score += (1 - target.hp / target.maxHp) * 8;              // finish the wounded
    if (target.kind === "cleric") score += 5;                 // silence the lantern
    if (target.kind === "mage") score += 3;
    return score;
  };

  const reach = reachable(state, enemy);
  let best = null;
  for (const tile of reach.values()) {
    for (const target of strikeFrom(tile.x, tile.y)) {
      const ground = terrainAt(tile.x, tile.y);
      let score = bargain(target, tile.x, tile.y) + ground.def * 1.5 + ground.evade * 0.05 - tile.cost * 0.2;
      // Spitters hate being cornered: a tile with a warden beside it is
      // worth less unless the shot kills.
      if (enemy.range[0] > 1 && wardens.some((w) => Math.abs(w.x - tile.x) + Math.abs(w.y - tile.y) === 1)) score -= 6;
      if (!best || score > best.score) best = { score, tile, target };
    }
  }
  if (best) {
    return { path: pathTo(reach, best.tile.x, best.tile.y), action: { type: "strike", target: best.target } };
  }

  // Nobody in reach: advance. Score every reachable tile by how close it
  // leaves the enemy to its nearest warden, with a taste for good ground
  // and, for the bridge, a push westward so the host actually crosses.
  let advance = null;
  for (const tile of reach.values()) {
    const nearest = Math.min(...wardens.map((w) => Math.abs(w.x - tile.x) + Math.abs(w.y - tile.y)));
    const ground = terrainAt(tile.x, tile.y);
    const score = -nearest * 10 + ground.def * 1.5 + ground.evade * 0.05 - tile.cost * 0.1 + (MAP[tile.y][tile.x] === "B" ? 2 : 0);
    if (!advance || score > advance.score) advance = { score, tile };
  }
  const path = advance ? pathTo(reach, advance.tile.x, advance.tile.y) : [];
  return { path, action: null };
}

// The Ashlord's crowd trick, checked by the shell before his plain strike.
export function ashlordCleaveTargets(state, enemy) {
  if (!enemy.boss) return [];
  const adjacent = sideUnits(state, "warden").filter((w) => dist(enemy, w) === 1);
  return adjacent.length >= 2 ? adjacent : [];
}

export function startWardenPhase(state) {
  state.phase = "warden";
  for (const u of state.units) { u.acted = false; u.moved = false; }
  for (const u of sideUnits(state, "warden")) {
    if (u.cdLeft > 0) u.cdLeft--;
    if (MAP[u.y][u.x] === "S" && u.hp < u.maxHp) {
      const mended = heal(state, u, u, 5);
      if (mended > 0) state.log.push(`${u.name} mends ${mended} HP in the lantern light.`);
    }
  }
}
