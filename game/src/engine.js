// Battle engine: grid, tide, initiative turn order, movement, combat forecasts.
import { CLASSES, FOES, MAPS, TERRAIN } from './data.js';
import { makeRng } from './random.js';

export const W = 12, H = 9;
export const key = (x, y) => x + ',' + y;
export const inGrid = (x, y) => x >= 0 && y >= 0 && x < W && y < H;
export const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

let nextId = 1;
function makeUnit(kind, side, x, y) {
  return {
    id: nextId++, kindId: kind.id, name: kind.name, glyph: kind.glyph, color: kind.color,
    side, x, y, hp: kind.hp, maxHp: kind.hp, atk: kind.atk, def: kind.def,
    move: kind.move, range: kind.range, speed: kind.speed,
    swim: !!kind.swim, fly: !!kind.fly, boss: !!kind.boss, healer: !!kind.healer,
    abilities: (kind.abilities || []).map((a) => ({ ...a, cdLeft: 0 })),
    shield: 0, rooted: 0, atkBuff: 0, acted: false, moved: false, alive: true,
  };
}

export function newBattle(mapIndex, squadIds, seed) {
  const map = MAPS[mapIndex];
  const rng = makeRng(seed || 12345);
  const units = [];
  squadIds.forEach((id, i) => {
    const cls = CLASSES.find((c) => c.id === id);
    const [x, y] = map.heroSpawns[i];
    units.push(makeUnit(cls, 'hero', x, y));
  });
  map.foeKinds.forEach((id, i) => {
    const foe = FOES.find((f) => f.id === id);
    const [x, y] = map.foeSpawns[i];
    units.push(makeUnit(foe, 'foe', x, y));
  });
  const gates = [];
  map.grid.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'G') gates.push({ x, y, open: false }); }));
  const state = {
    mapIndex, map, rng, units, gates,
    round: 1, tide: map.tideStart, tideEvery: mapIndex === 5 ? 1 : 2,
    order: [], turnIdx: 0, phase: 'battle', log: [], winner: null,
    floaters: [], shake: 0,
  };
  log(state, map.name + ' — ' + objectiveText(state));
  startRound(state);
  return state;
}

export function objectiveText(state) {
  const m = state.map;
  if (m.objective === 'boss') return 'Defeat the boss before round ' + m.rounds + '.';
  if (m.objective === 'hold') return 'Hold the tide shrine (+) for ' + m.rounds + ' rounds, or rout the raiders.';
  return 'Rout the raider force before round ' + m.rounds + '.';
}

export function log(state, text) {
  state.log.push(text);
  if (state.log.length > 40) state.log.shift();
}

export function tileAt(state, x, y) { return TERRAIN[state.map.grid[y][x]]; }
export function unitAt(state, x, y) { return state.units.find((u) => u.alive && u.x === x && u.y === y); }
export function isFlooded(state, x, y) {
  const t = tileAt(state, x, y);
  return t.elev >= 0 && t.elev < state.tide && t.cost < 99; // high stone (elev 2) never floods
}
export function isDeep(state, x, y) { return tileAt(state, x, y).elev < 0; }

function passable(state, unit, x, y) {
  if (!inGrid(x, y)) return false;
  const t = tileAt(state, x, y);
  if (unit.fly) return true;
  if (t.elev < 0) return unit.swim;
  return t.cost < 99;
}
function moveCost(state, unit, x, y) {
  if (unit.fly) return 1;
  let c = tileAt(state, x, y).cost;
  if (c >= 99) c = 1; // swimmer in a channel
  if (isFlooded(state, x, y) && !unit.swim) c += 2; // wading against the tide
  return c;
}

// Dijkstra over the grid: every tile the unit can reach this turn, with cost + path.
export function reachableTiles(state, unit) {
  const budget = unit.rooted > 0 ? 0 : unit.move + (unit.surge || 0);
  const best = new Map([[key(unit.x, unit.y), { x: unit.x, y: unit.y, cost: 0, prev: null }]]);
  const queue = [best.get(key(unit.x, unit.y))];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!passable(state, unit, x, y)) continue;
      const occ = unitAt(state, x, y);
      if (occ && occ.side !== unit.side) continue; // cannot pass through foes
      const cost = cur.cost + moveCost(state, unit, x, y);
      if (cost > budget) continue;
      const k = key(x, y);
      if (!best.has(k) || cost < best.get(k).cost) {
        const node = { x, y, cost, prev: cur };
        best.set(k, node); queue.push(node);
      }
    }
  }
  // Cannot stop on an occupied tile.
  for (const [k, node] of [...best]) {
    const occ = unitAt(state, node.x, node.y);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

// BFS distance field from a target tile over terrain this unit can cross.
// The AI scores tiles by true path distance, so it routes around walls and
// sluice yards instead of pressing against them (found by bot sims).
export function distanceField(state, unit, tx, ty) {
  const field = new Map([[key(tx, ty), 0]]);
  const queue = [{ x: tx, y: ty, d: 0 }];
  while (queue.length) {
    const cur = queue.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const x = cur.x + dx, y = cur.y + dy;
      if (!inGrid(x, y) || field.has(key(x, y))) continue;
      if (!passable(state, unit, x, y) && !(x === unit.x && y === unit.y)) continue;
      field.set(key(x, y), cur.d + 1);
      queue.push({ x, y, d: cur.d + 1 });
    }
  }
  return field;
}

export function pathTo(node) {
  const path = [];
  for (let n = node; n; n = n.prev) path.unshift({ x: n.x, y: n.y });
  return path;
}

// Tiles a unit could strike from a given tile (Manhattan range, min 1).
export function attackTilesFrom(x, y, range) {
  const out = [];
  for (let dx = -range; dx <= range; dx++)
    for (let dy = -range; dy <= range; dy++) {
      const d = Math.abs(dx) + Math.abs(dy);
      if (d >= 1 && d <= range && inGrid(x + dx, y + dy)) out.push({ x: x + dx, y: y + dy });
    }
  return out;
}

// Combat forecast: hit chance from cover + elevation, damage, counterattack.
export function forecast(state, attacker, defender, power) {
  const cover = tileAt(state, defender.x, defender.y).cover;
  const elevDiff = tileAt(state, attacker.x, attacker.y).elev - tileAt(state, defender.x, defender.y).elev;
  let hit = 88 - cover + elevDiff * 8;
  if (isFlooded(state, defender.x, defender.y)) hit += 10; // floundering target
  hit = Math.max(35, Math.min(100, hit));
  const dmg = Math.max(1, (power ?? attacker.atk + attacker.atkBuff) - defender.def + Math.max(0, elevDiff));
  let counter = null;
  if (defender.alive && dist(attacker, defender) <= defender.range) {
    counter = Math.max(1, Math.round((defender.atk - attacker.def) * 0.5));
  }
  return { hit, dmg, counter, cover, elevDiff };
}

export function dealDamage(state, target, amount, sourceName) {
  let left = amount;
  if (target.shield > 0) { const absorbed = Math.min(target.shield, left); target.shield -= absorbed; left -= absorbed; }
  target.hp -= left;
  state.floaters.push({ x: target.x, y: target.y, text: '-' + amount, color: target.side === 'hero' ? '#ff8a7a' : '#ffd76a', t: 0 });
  if (target.hp <= 0 && target.alive) {
    target.hp = 0; target.alive = false;
    log(state, target.name + ' is taken by the tide.');
    state.floaters.push({ x: target.x, y: target.y, text: 'DOWN', color: '#ffffff', t: 0 });
  }
  checkEnd(state);
  return left;
}

export function healUnit(state, target, amount) {
  const healed = Math.min(amount, target.maxHp - target.hp);
  target.hp += healed;
  state.floaters.push({ x: target.x, y: target.y, text: '+' + healed, color: '#8aff9a', t: 0 });
  return healed;
}

// A basic attack (or strike ability) with forecast rolls and counterattack.
export function performAttack(state, attacker, defender, power, label) {
  const f = forecast(state, attacker, defender, power);
  const roll = state.rng() * 100;
  if (roll < f.hit) {
    log(state, attacker.name + ' ' + (label || 'strikes') + ' ' + defender.name + ' for ' + f.dmg + '.');
    dealDamage(state, defender, f.dmg, attacker.name);
  } else {
    log(state, attacker.name + ' misses ' + defender.name + ' (' + f.hit + '%).');
    state.floaters.push({ x: defender.x, y: defender.y, text: 'MISS', color: '#cfd8dc', t: 0 });
  }
  if (defender.alive && attacker.alive && f.counter !== null && power === undefined) {
    log(state, defender.name + ' counters for ' + f.counter + '.');
    dealDamage(state, attacker, f.counter, defender.name);
  }
  state.shake = 4;
}

// Shove/pull a unit one tile; slamming into rock, deep water or a unit hurts.
export function shove(state, unit, dx, dy) {
  const x = unit.x + dx, y = unit.y + dy;
  if (!inGrid(x, y) || unitAt(state, x, y) || tileAt(state, x, y).cost >= 99 && !unit.fly) {
    if (!unit.fly && inGrid(x, y) && isDeep(state, x, y) && !unit.swim) {
      unit.x = x; unit.y = y;
      log(state, unit.name + ' is shoved into the deep channel!');
      dealDamage(state, unit, 8, 'the channel');
      return;
    }
    log(state, unit.name + ' slams into an obstacle (+3).');
    dealDamage(state, unit, 3, 'the slam');
    return;
  }
  unit.x = x; unit.y = y;
  if (isFlooded(state, x, y)) log(state, unit.name + ' is shoved into the flood.');
}

// Use one of a hero's abilities on a target tile/unit. Returns true if spent.
export function useAbility(state, unit, ability, target) {
  const foe = target && target.side !== unit.side ? target : null;
  const ally = target && target.side === unit.side ? target : null;
  switch (ability.kind) {
    case 'strike': if (!foe) return false; performAttack(state, unit, foe, ability.power, 'uses ' + ability.name + ' on'); break;
    case 'blast': {
      if (!target) return false;
      const victims = state.units.filter((u) => u.alive && u.side !== unit.side && Math.abs(u.x - target.x) + Math.abs(u.y - target.y) <= 1);
      if (!victims.length) return false;
      log(state, unit.name + ' unleashes ' + ability.name + '!');
      victims.forEach((v) => dealDamage(state, v, Math.max(1, ability.power - v.def), ability.name));
      state.shake = 6; break;
    }
    case 'heal': { const t = ally || unit; healUnit(state, t, ability.power); log(state, unit.name + ' heals ' + t.name + '.'); break; }
    case 'push': if (!foe) return false; performAttack(state, unit, foe, ability.power, 'shoves'); if (foe.alive) shove(state, foe, Math.sign(foe.x - unit.x), Math.sign(foe.y - unit.y)); break;
    case 'pull': if (!foe) return false; performAttack(state, unit, foe, ability.power, 'hooks'); if (foe.alive) shove(state, foe, Math.sign(unit.x - foe.x), Math.sign(unit.y - foe.y)); break;
    case 'root': if (!foe) return false; performAttack(state, unit, foe, ability.power, 'binds'); if (foe.alive) { foe.rooted = 2; log(state, foe.name + ' is rooted in place!'); } break;
    case 'shield': unit.shield += ability.power; log(state, unit.name + ' raises a shield (' + ability.power + ').'); break;
    case 'surge': unit.surge = (unit.surge || 0) + ability.power; unit.moved = false; log(state, unit.name + ' surges +' + ability.power + ' move.'); break;
    case 'drain':
      if (state.tide <= state.map.tideStart) { log(state, 'The tide is already at its lowest here.'); return false; }
      state.tide -= 1; log(state, unit.name + ' drains the basin — tide falls to step ' + state.tide + '.'); break;
    case 'rally': {
      const allies = state.units.filter((u) => u.alive && u.side === unit.side && dist(unit, u) <= 2);
      allies.forEach((a) => { a.atkBuff += ability.power; });
      log(state, unit.name + ' rallies ' + allies.length + ' wardens (+' + ability.power + ' ATK).'); break;
    }
    default: return false;
  }
  ability.cdLeft = ability.cd;
  return true;
}

// Working a sluice gate next to you: open drains the tide, close lets it climb.
export function workGate(state, unit, gate) {
  if (dist(unit, gate) !== 1) return false;
  gate.open = !gate.open;
  if (gate.open && state.tide > state.map.tideStart) {
    state.tide -= 1;
    log(state, unit.name + ' opens the sluice — tide falls to step ' + state.tide + '.');
  } else if (!gate.open) {
    log(state, unit.name + ' closes the sluice gate.');
  } else {
    log(state, unit.name + ' opens the sluice, but the basin is already drained.');
  }
  return true;
}

export function startRound(state) {
  state.order = state.units.filter((u) => u.alive)
    .sort((a, b) => b.speed - a.speed || a.id - b.id);
  state.turnIdx = 0;
  state.units.forEach((u) => { u.acted = false; u.moved = false; u.surge = 0; });
}
export function currentUnit(state) {
  while (state.turnIdx < state.order.length && !state.order[state.turnIdx].alive) state.turnIdx++;
  return state.order[state.turnIdx] || null;
}

// End the current unit's turn; advance initiative, rounds and the tide.
export function endTurn(state) {
  const u = currentUnit(state);
  if (u) {
    u.acted = true;
    u.abilities.forEach((a) => { if (a.cdLeft > 0) a.cdLeft--; });
    if (u.rooted > 0) u.rooted--;
    u.atkBuff = 0;
  }
  state.turnIdx++;
  if (!currentUnit(state)) endRound(state);
}

function endRound(state) {
  // Flood damage + shrine healing at round end.
  for (const u of state.units) {
    if (!u.alive || u.fly || u.swim) continue;
    if (isDeep(state, u.x, u.y)) { log(state, u.name + ' is drowning in the channel!'); dealDamage(state, u, 8, 'drowning'); }
    else if (isFlooded(state, u.x, u.y)) { log(state, u.name + ' is caught by the flood (-2).'); dealDamage(state, u, 2, 'the flood'); }
    if (u.alive && state.map.grid[u.y][u.x] === '+') healUnit(state, u, 4);
  }
  if (checkEnd(state)) return;
  state.round++;
  if (state.round > state.map.rounds) {
    if (state.map.objective === 'hold') return finish(state, 'hero', 'The shrine held until the tide turned!');
    return finish(state, 'foe', 'The tide took the causeway — out of rounds.');
  }
  if ((state.round - 1) % state.tideEvery === 0 && state.tide < 2) {
    state.tide++;
    log(state, 'THE TIDE CLIMBS to step ' + state.tide + ' — low ground drowns!');
    state.shake = 6;
  }
  log(state, '— Round ' + state.round + ' · tide step ' + state.tide + ' —');
  startRound(state);
}

export function checkEnd(state) {
  if (state.winner) return true;
  const heroes = state.units.filter((u) => u.alive && u.side === 'hero');
  const foes = state.units.filter((u) => u.alive && u.side === 'foe');
  if (!heroes.length) return finish(state, 'foe', 'The wardens are lost to the water.');
  if (state.map.objective === 'boss' && !foes.some((f) => f.boss)) return finish(state, 'hero', 'The boss falls — the causeway is yours!');
  if (!foes.length) return finish(state, 'hero', 'Every raider routed. The tide retreats.');
  return false;
}
function finish(state, winner, text) {
  state.winner = winner; state.phase = 'over'; state.endText = text;
  log(state, text);
  return true;
}
