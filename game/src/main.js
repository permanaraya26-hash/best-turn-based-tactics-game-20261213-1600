// TIDELOCK WARDENS app: screens, input (mouse + keyboard), enemy turn driver.
import { CLASSES, MAPS, TERRAIN } from './data.js';
import {
  newBattle, currentUnit, reachableTiles, attackTilesFrom, pathTo, unitAt,
  performAttack, useAbility, workGate, endTurn, dist, tileAt, isFlooded, log, key,
} from './engine.js';
import { playFoeTurn } from './ai.js';
import { renderTitle, renderCampaign, renderBattle, renderOverlay, TILE, OX, OY } from './render.js';
import { setupShot } from './shots.js';
import { sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

const app = {
  screen: 'title', // title | campaign | battle
  squad: ['warden', 'harpooner', 'sluicewright', 'diver', 'bellringer'],
  mapIndex: 0, state: null,
  reach: null, targetTiles: null, path: null, cursor: null,
  ability: null, forecastFoe: null, hoverInfo: null, help: false,
  buttons: [], busy: false,
};

function fitCanvas() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 800);
  canvas.style.width = Math.floor(1280 * scale) + 'px';
  canvas.style.height = Math.floor(800 * scale) + 'px';
}
window.addEventListener('resize', fitCanvas); fitCanvas();

// Recompute highlights for whoever is acting now.
app.refreshTurn = function refreshTurn() {
  const s = app.state;
  app.ability = null; app.path = null;
  if (!s || s.winner) { app.reach = null; app.targetTiles = null; return; }
  const cur = currentUnit(s);
  if (cur && cur.side === 'hero') {
    app.reach = cur.moved ? new Map() : reachableTiles(s, cur);
    app.targetTiles = attackTilesFrom(cur.x, cur.y, cur.range)
      .filter((t) => { const u = unitAt(s, t.x, t.y); return u && u.side === 'foe'; });
    app.cursor = { x: cur.x, y: cur.y };
  } else { app.reach = null; app.targetTiles = null; }
};

function startBattle() {
  app.state = newBattle(app.mapIndex, app.squad, 1000 + app.mapIndex * 131);
  app.screen = 'battle'; app.forecastFoe = null;
  sfx.bell();
  app.refreshTurn();
  maybeRunFoes();
}

// After a hero acts, run foe turns one by one with a readable pause.
function maybeRunFoes() {
  const s = app.state;
  if (!s || s.winner || app.busy) return;
  const cur = currentUnit(s);
  if (!cur) { app.refreshTurn(); return; }
  if (cur.side === 'hero') { app.refreshTurn(); return; }
  app.busy = true; app.reach = null; app.targetTiles = null;
  setTimeout(() => {
    playFoeTurn(s, cur);
    sfx.hit();
    endTurn(s);
    app.busy = false;
    if (s.winner) { s.winner === 'hero' ? sfx.win() : sfx.lose(); app.refreshTurn(); return; }
    maybeRunFoes();
  }, 620);
}

function heroActed() {
  const s = app.state;
  endTurn(s);
  app.forecastFoe = null;
  if (s.winner) { s.winner === 'hero' ? sfx.win() : sfx.lose(); app.refreshTurn(); return; }
  maybeRunFoes();
}

function adjacentGate(unit) {
  return app.state.gates.find((g) => dist(unit, g) === 1);
}

// Buttons for the current screen (single source for draw + hit test).
function computeButtons() {
  const b = [];
  if (app.screen === 'title') {
    b.push({ id: 'start', label: app.squad.length === 5 ? '⚓  BEGIN THE CAMPAIGN' : 'CHOOSE ' + (5 - app.squad.length) + ' MORE WARDENS',
      x: 440, y: 692, w: 400, h: 54, size: 20, disabled: app.squad.length !== 5 });
    b.push({ id: 'help', label: 'HOW TO PLAY (H)', x: 880, y: 692, w: 220, h: 54, size: 17 });
  } else if (app.screen === 'campaign') {
    b.push({ id: 'battle', label: '⚔  BEGIN BATTLE — ' + MAPS[app.mapIndex].name.split('· ')[1].toUpperCase(),
      x: 390, y: 662, w: 500, h: 56, size: 19 });
  } else if (app.screen === 'battle' && app.state) {
    const s = app.state, cur = currentUnit(s);
    if (s.winner) {
      const won = s.winner === 'hero';
      const last = app.mapIndex >= MAPS.length - 1;
      b.push({ id: won && !last ? 'next' : won ? 'again' : 'retry',
        label: won && !last ? '▶  NEXT MAP: ' + MAPS[app.mapIndex + 1].name.split('· ')[1].toUpperCase()
          : won ? '⚓  CAMPAIGN COMPLETE — PLAY AGAIN' : '↻  RETRY THIS MAP',
        x: 390, y: 440, w: 500, h: 56, size: 19 });
      b.push({ id: 'title', label: 'TITLE / NEW SQUAD', x: 490, y: 512, w: 300, h: 46, size: 16 });
    } else if (cur && cur.side === 'hero' && !app.busy) {
      cur.abilities.forEach((a, i) => {
        b.push({ id: 'ability' + i, x: 814, y: 470 + i * 52, w: 420, h: 44, size: 15.5,
          label: (i + 1) + ' · ' + a.name + ' — ' + a.desc + (a.cdLeft > 0 ? '  (cd ' + a.cdLeft + ')' : ''),
          disabled: a.cdLeft > 0, hot: app.ability === a });
      });
      const gate = adjacentGate(cur);
      b.push({ id: 'gate', x: 814, y: 470 + 3 * 52, w: 204, h: 44, size: 15.5,
        label: gate ? (gate.open ? 'G · Close sluice' : 'G · Open sluice ↓tide') : 'G · No gate adjacent',
        disabled: !gate });
      b.push({ id: 'wait', x: 1030, y: 470 + 3 * 52, w: 204, h: 44, size: 16, label: 'SPACE · Wait / end' });
    }
  }
  app.buttons = b;
  return b;
}

function onButton(id) {
  sfx.select();
  if (id === 'start') { app.mapIndex = 0; app.screen = 'campaign'; }
  else if (id === 'help') app.help = true;
  else if (id === 'battle') startBattle();
  else if (id === 'next') { app.mapIndex++; app.screen = 'campaign'; }
  else if (id === 'retry') startBattle();
  else if (id === 'again' || id === 'title') { app.screen = 'title'; app.state = null; }
  else if (id === 'wait') heroActed();
  else if (id === 'gate') {
    const cur = currentUnit(app.state);
    const gate = adjacentGate(cur);
    if (gate && workGate(app.state, cur, gate)) { sfx.tide(); heroActed(); }
  } else if (id.startsWith('ability')) {
    const cur = currentUnit(app.state);
    const a = cur.abilities[Number(id.slice(7))];
    if (a.cdLeft > 0) return;
    if (a.range === 0) { // self ability resolves at once (surge keeps the turn)
      if (useAbility(app.state, cur, a, cur)) {
        sfx.heal();
        if (a.kind === 'surge') app.refreshTurn(); else heroActed();
      }
      return;
    }
    app.ability = app.ability === a ? null : a;
    app.targetTiles = app.ability
      ? attackTilesFrom(cur.x, cur.y, a.range).filter((t) => {
          const u = unitAt(app.state, t.x, t.y);
          if (a.kind === 'heal') return u && u.side === 'hero';
          if (a.kind === 'blast') return true;
          return u && u.side === 'foe';
        })
      : attackTilesFrom(cur.x, cur.y, cur.range).filter((t) => { const u = unitAt(app.state, t.x, t.y); return u && u.side === 'foe'; });
    if (a.kind === 'drain' || a.kind === 'rally') { // no target needed
      if (useAbility(app.state, cur, a, cur)) { sfx.tide(); heroActed(); }
      app.ability = null;
    }
  }
}

function clickTile(x, y) {
  const s = app.state;
  if (!s || s.winner || app.busy) return;
  const cur = currentUnit(s);
  if (!cur || cur.side !== 'hero') return;
  const clicked = unitAt(s, x, y);
  if (app.ability) {
    const a = app.ability;
    const target = clicked || { x, y };
    if (dist(cur, target) <= a.range && dist(cur, target) >= 1 && useAbility(s, cur, a, target)) {
      sfx.hit(); app.ability = null; heroActed();
    }
    return;
  }
  if (clicked && clicked.side === 'foe' && dist(cur, clicked) <= cur.range && dist(cur, clicked) >= 1) {
    performAttack(s, cur, clicked);
    sfx.hit(); heroActed(); return;
  }
  if (!cur.moved && app.reach && app.reach.has(key(x, y))) {
    const node = app.reach.get(key(x, y));
    cur.x = x; cur.y = y; cur.moved = true;
    sfx.move();
    log(s, cur.name + ' moves to ' + tileAt(s, x, y).name.toLowerCase() +
      (isFlooded(s, x, y) ? ' — flooded ground!' : '.'));
    void node;
    app.reach = new Map();
    app.targetTiles = attackTilesFrom(cur.x, cur.y, cur.range)
      .filter((t) => { const u = unitAt(s, t.x, t.y); return u && u.side === 'foe'; });
    if (!app.targetTiles.length && !adjacentGate(cur)) {
      // Nothing to strike and no gate: still let player use abilities or wait.
    }
  }
}

function toCanvas(ev) {
  const r = canvas.getBoundingClientRect();
  return { x: (ev.clientX - r.left) * 1280 / r.width, y: (ev.clientY - r.top) * 800 / r.height };
}
canvas.addEventListener('click', (ev) => {
  const p = toCanvas(ev);
  if (app.help) { app.help = false; return; }
  computeButtons();
  const b = app.buttons.find((bb) => !bb.disabled && p.x >= bb.x && p.x <= bb.x + bb.w && p.y >= bb.y && p.y <= bb.y + bb.h);
  if (b) { onButton(b.id); return; }
  if (app.screen === 'title') {
    CLASSES.forEach((cls, i) => {
      const x = 70 + (i % 4) * 292, y = 232 + Math.floor(i / 4) * 168;
      if (p.x >= x && p.x <= x + 272 && p.y >= y && p.y <= y + 152) {
        const at = app.squad.indexOf(cls.id);
        if (at >= 0) app.squad.splice(at, 1);
        else if (app.squad.length < 5) app.squad.push(cls.id);
        sfx.select();
      }
    });
    return;
  }
  if (app.screen === 'battle') {
    const tx = Math.floor((p.x - OX) / TILE), ty = Math.floor((p.y - OY) / TILE);
    if (tx >= 0 && ty >= 0 && tx < 12 && ty < 9) clickTile(tx, ty);
  }
});
canvas.addEventListener('mousemove', (ev) => {
  const p = toCanvas(ev);
  if (app.screen !== 'battle' || !app.state) return;
  const tx = Math.floor((p.x - OX) / TILE), ty = Math.floor((p.y - OY) / TILE);
  if (tx < 0 || ty < 0 || tx >= 12 || ty >= 9) { app.path = null; return; }
  app.cursor = { x: tx, y: ty };
  const s = app.state, cur = currentUnit(s);
  const u = unitAt(s, tx, ty);
  app.forecastFoe = u && u.side === 'foe' && cur && cur.side === 'hero' ? u : app.forecastFoe;
  const terr = TERRAIN[s.map.grid[ty][tx]];
  app.hoverInfo = terr.name + ' · height ' + terr.elev + (terr.cover ? ' · cover ' + terr.cover : '') +
    (isFlooded(s, tx, ty) ? ' · FLOODED (-2 HP at round end, +2 move to wade)' : '') +
    (u ? ' · ' + u.name + ' HP ' + u.hp + '/' + u.maxHp + ' ATK ' + u.atk + ' DEF ' + u.def + ' RNG ' + u.range : '');
  app.path = cur && cur.side === 'hero' && app.reach && app.reach.has(key(tx, ty))
    ? pathTo(app.reach.get(key(tx, ty))) : null;
});
window.addEventListener('keydown', (ev) => {
  const k = ev.key.toLowerCase();
  if (k === 'h') { app.help = !app.help; return; }
  if (app.help) { app.help = false; return; }
  if (app.screen === 'title' && (k === 'enter' || k === ' ')) { if (app.squad.length === 5) onButton('start'); return; }
  if (app.screen === 'campaign' && (k === 'enter' || k === ' ')) { onButton('battle'); return; }
  if (app.screen !== 'battle' || !app.state) return;
  if (app.state.winner) { if (k === 'enter' || k === ' ') { computeButtons(); if (app.buttons[0]) onButton(app.buttons[0].id); } return; }
  const cur = currentUnit(app.state);
  if (!cur || cur.side !== 'hero' || app.busy) return;
  if (k === ' ') { ev.preventDefault(); heroActed(); }
  else if (k === 'g') onButton('gate');
  else if (k >= '1' && k <= '3') onButton('ability' + (Number(k) - 1));
  else if (k === 'escape') { app.ability = null; app.refreshTurn(); }
  else if (k.startsWith('arrow')) {
    ev.preventDefault();
    app.cursor = app.cursor || { x: cur.x, y: cur.y };
    if (k === 'arrowleft') app.cursor.x = Math.max(0, app.cursor.x - 1);
    if (k === 'arrowright') app.cursor.x = Math.min(11, app.cursor.x + 1);
    if (k === 'arrowup') app.cursor.y = Math.max(0, app.cursor.y - 1);
    if (k === 'arrowdown') app.cursor.y = Math.min(8, app.cursor.y + 1);
    const u = unitAt(app.state, app.cursor.x, app.cursor.y);
    if (u && u.side === 'foe') app.forecastFoe = u;
    app.path = app.reach && app.reach.has(key(app.cursor.x, app.cursor.y))
      ? pathTo(app.reach.get(key(app.cursor.x, app.cursor.y))) : null;
  } else if (k === 'enter' && app.cursor) clickTile(app.cursor.x, app.cursor.y);
});

// Screenshot states for the dossier (real states, deterministic seed).
const shot = new URLSearchParams(location.search).get('shot');
if (shot) setupShot(app, shot);

let last = performance.now();
function frame(now) {
  const dt = Math.min(50, now - last); last = now;
  if (app.state) {
    app.state.floaters = app.state.floaters.filter((f) => (f.t += dt / 16.7) < 60);
    if (app.state.shake > 0) app.state.shake = Math.max(0, app.state.shake - dt / 30);
  }
  computeButtons();
  const view = { ...app, buttons: app.buttons };
  if (app.screen === 'title') renderTitle(ctx, view, now);
  else if (app.screen === 'campaign') renderCampaign(ctx, view, now);
  else renderBattle(ctx, view, now);
  if (app.help || (app.state && app.state.winner && app.screen === 'battle')) renderOverlay(ctx, view, now);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Exposed for headless play-tests.
window.__tidelock = app;
