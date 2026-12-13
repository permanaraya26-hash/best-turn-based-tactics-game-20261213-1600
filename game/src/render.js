// Canvas rendering: title/draft, campaign map, battle grid + panels, overlays.
import { CLASSES, MAPS, COUNTS, TERRAIN } from './data.js';
import { W, H, tileAt, isFlooded, isDeep, forecast, objectiveText, currentUnit, dist } from './engine.js';

export const TILE = 62, OX = 28, OY = 108;
export const tileCenter = (x, y) => ({ px: OX + x * TILE + TILE / 2, py: OY + y * TILE + TILE / 2 });

const INK = '#eaf6f8', DIM = '#9fc3cc', PANEL = 'rgba(8,42,54,0.92)', GOLD = '#e8b13c', RED = '#ff7a66', TEAL = '#4fc3d9';

function rr(c, x, y, w, h, r) {
  c.beginPath();
  c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
function text(c, s, x, y, size, color, align = 'left', bold = false) {
  c.font = (bold ? '700 ' : '') + size + 'px Georgia, serif';
  c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle';
  c.fillText(s, x, y);
}
function wrap(c, s, x, y, maxW, size, color, lh = 19) {
  c.font = size + 'px Georgia, serif';
  const words = s.split(' '); let line = '', yy = y;
  for (const w of words) {
    if (c.measureText(line + ' ' + w).width > maxW && line) { text(c, line, x, yy, size, color); line = w; yy += lh; }
    else line = line ? line + ' ' + w : w;
  }
  if (line) text(c, line, x, yy, size, color);
  return yy + lh;
}
function backdrop(c, t) {
  const g = c.createLinearGradient(0, 0, 0, 800);
  g.addColorStop(0, '#0a3442'); g.addColorStop(0.6, '#072631'); g.addColorStop(1, '#041a22');
  c.fillStyle = g; c.fillRect(0, 0, 1280, 800);
  c.strokeStyle = 'rgba(79,195,217,0.13)'; c.lineWidth = 2;
  for (let i = 0; i < 7; i++) {
    c.beginPath();
    for (let x = 0; x <= 1280; x += 32) {
      const y = 700 + i * 16 + Math.sin(x / 90 + t / 900 + i) * 5;
      x === 0 ? c.moveTo(x, y) : c.lineTo(x, y);
    }
    c.stroke();
  }
}
export function drawButton(c, b, t) {
  const dis = b.disabled;
  c.fillStyle = dis ? 'rgba(40,60,66,0.9)' : (b.hot ? '#1d6a7d' : '#124b5c');
  rr(c, b.x, b.y, b.w, b.h, 8); c.fill();
  c.strokeStyle = dis ? '#33525c' : GOLD; c.lineWidth = b.hot ? 2.5 : 1.5; c.stroke();
  text(c, b.label, b.x + b.w / 2, b.y + b.h / 2, b.size || 17, dis ? '#7d99a1' : INK, 'center', true);
  void t;
}

// ---------- Title + squad draft ----------
export function renderTitle(c, view, t) {
  backdrop(c, t);
  text(c, 'TIDELOCK WARDENS', 640, 66, 58, GOLD, 'center', true);
  text(c, 'Every second round the tide climbs one step and drowns the low ground.', 640, 112, 21, INK, 'center');
  text(c, 'Hold the high tiles, work the sluice gates, rout the raiders before the water takes the causeway.', 640, 140, 18, DIM, 'center');
  text(c, COUNTS.classes + ' warden classes · ' + COUNTS.abilities + ' abilities · ' + COUNTS.foes + ' foe kinds · ' +
    COUNTS.bosses + ' bosses · ' + COUNTS.maps + ' campaign maps · ' + COUNTS.terrain + ' terrain kinds · rising-tide clock',
    640, 172, 18, TEAL, 'center', true);
  text(c, 'DRAFT YOUR SQUAD OF 5  (' + view.squad.length + '/5 chosen — click a class card)', 640, 208, 17, INK, 'center', true);
  CLASSES.forEach((cls, i) => {
    const x = 70 + (i % 4) * 292, y = 232 + Math.floor(i / 4) * 168, w = 272, h = 152;
    const chosen = view.squad.includes(cls.id);
    c.fillStyle = chosen ? 'rgba(29,106,125,0.95)' : PANEL; rr(c, x, y, w, h, 10); c.fill();
    c.strokeStyle = chosen ? GOLD : '#2a5a6a'; c.lineWidth = chosen ? 3 : 1.5; c.stroke();
    drawToken(c, x + 34, y + 36, cls, 22, false);
    text(c, cls.name.toUpperCase(), x + 68, y + 28, 19, chosen ? GOLD : INK, 'left', true);
    text(c, 'HP ' + cls.hp + '  ATK ' + cls.atk + '  DEF ' + cls.def + '  MOVE ' + cls.move + '  RNG ' + cls.range + '  SPD ' + cls.speed,
      x + 68, y + 52, 14.5, TEAL);
    wrap(c, cls.blurb, x + 16, y + 82, w - 32, 14.5, DIM, 18);
    text(c, cls.abilities.map((a) => a.name).join(' · '), x + 16, y + h - 16, 13, chosen ? '#ffd76a' : '#7fa8b3');
    if (chosen) text(c, 'IN SQUAD ✓', x + w - 14, y + 24, 14, GOLD, 'right', true);
  });
  view.buttons.forEach((b) => drawButton(c, b, t));
  text(c, 'Mouse: click tiles & buttons · Keys: arrows + Enter, 1-3 abilities, G gate, Space wait, H help', 640, 772, 15, DIM, 'center');
}

// ---------- Campaign map ----------
export function renderCampaign(c, view, t) {
  backdrop(c, t);
  text(c, 'THE CAUSEWAY CAMPAIGN', 640, 70, 44, GOLD, 'center', true);
  text(c, 'Six maps between the harbour and the Mother of Tides. Your squad heals between maps; the tide does not wait.', 640, 112, 18, DIM, 'center');
  MAPS.forEach((m, i) => {
    const x = 150 + i * 196, y = 330 + Math.sin(i * 1.4) * 70;
    if (i > 0) {
      const px = 150 + (i - 1) * 196, py = 330 + Math.sin((i - 1) * 1.4) * 70;
      c.strokeStyle = i <= view.mapIndex ? GOLD : '#2a5a6a'; c.lineWidth = 4; c.setLineDash([8, 7]);
      c.beginPath(); c.moveTo(px, py); c.lineTo(x, y); c.stroke(); c.setLineDash([]);
    }
    const done = i < view.mapIndex, now = i === view.mapIndex;
    c.fillStyle = done ? '#1d6a7d' : now ? GOLD : '#12333f';
    c.beginPath(); c.arc(x, y, now ? 40 : 32, 0, Math.PI * 2); c.fill();
    c.strokeStyle = INK; c.lineWidth = 2; c.stroke();
    text(c, done ? '✓' : String(i + 1), x, y, 28, done || now ? '#06222b' : DIM, 'center', true);
    text(c, m.name.split('· ')[1], x, y + 62, 16, now ? GOLD : DIM, 'center', true);
    text(c, m.objective === 'boss' ? 'BOSS' : m.objective === 'hold' ? 'HOLD SHRINE' : 'ROUT', x, y + 84, 13, TEAL, 'center');
  });
  const m = MAPS[view.mapIndex];
  c.fillStyle = PANEL; rr(c, 290, 520, 700, 118, 12); c.fill();
  c.strokeStyle = '#2a5a6a'; c.stroke();
  text(c, m.name.toUpperCase(), 640, 548, 24, INK, 'center', true);
  wrap(c, m.intro, 330, 582, 620, 17, DIM, 22);
  view.buttons.forEach((b) => drawButton(c, b, t));
}

// ---------- Battle ----------
function drawToken(c, px, py, unit, r, dimmed) {
  c.save();
  if (dimmed) c.globalAlpha = 0.45;
  c.fillStyle = 'rgba(0,0,0,0.35)';
  c.beginPath(); c.ellipse(px, py + r * 0.85, r * 0.9, r * 0.32, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = unit.color;
  c.beginPath(); c.arc(px, py, r, 0, Math.PI * 2); c.fill();
  c.strokeStyle = unit.side === 'foe' ? '#3a0d08' : '#06222b'; c.lineWidth = 2.5; c.stroke();
  c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 1.5;
  c.beginPath(); c.arc(px, py, r - 4, Math.PI * 1.05, Math.PI * 1.75); c.stroke();
  text(c, unit.glyph, px, py + 1, r * 1.05, '#10222a', 'center', true);
  c.restore();
}

function drawTile(c, state, x, y, t) {
  const ch = state.map.grid[y][x], terr = TERRAIN[ch];
  const px = OX + x * TILE, py = OY + y * TILE;
  c.fillStyle = (x + y) % 2 ? terr.color : terr.dark;
  c.fillRect(px, py, TILE, TILE);
  c.strokeStyle = 'rgba(4,26,34,0.45)'; c.lineWidth = 1;
  c.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  // elevation pips
  if (terr.elev > 0) {
    c.fillStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < terr.elev; i++) c.fillRect(px + 5 + i * 7, py + TILE - 9, 5, 4);
  }
  if (ch === '#') { // wreck rock
    c.fillStyle = '#5d5a52';
    c.beginPath(); c.moveTo(px + 8, py + 50); c.lineTo(px + 24, py + 14); c.lineTo(px + 42, py + 26);
    c.lineTo(px + 54, py + 50); c.closePath(); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.25)';
    c.beginPath(); c.moveTo(px + 24, py + 14); c.lineTo(px + 34, py + 34); c.lineTo(px + 18, py + 38); c.closePath(); c.fill();
  } else if (ch === 'r') { // reeds
    c.strokeStyle = '#7fae4c'; c.lineWidth = 2.5;
    for (let i = 0; i < 6; i++) {
      const rx = px + 10 + i * 9;
      c.beginPath(); c.moveTo(rx, py + 54); c.quadraticCurveTo(rx + 3, py + 30, rx + Math.sin(t / 500 + i + x) * 4, py + 14); c.stroke();
    }
  } else if (ch === 'G') { // sluice gate
    const gate = state.gates.find((g) => g.x === x && g.y === y);
    c.fillStyle = '#174b5c'; c.fillRect(px + 6, py + 8, TILE - 12, TILE - 16);
    c.strokeStyle = gate && gate.open ? '#8aff9a' : GOLD; c.lineWidth = 3;
    for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(px + 14 + i * 12, py + 10); c.lineTo(px + 14 + i * 12, py + TILE - 10); c.stroke(); }
    text(c, gate && gate.open ? 'OPEN' : 'GATE', px + TILE / 2, py + TILE - 8, 10, gate && gate.open ? '#8aff9a' : GOLD, 'center', true);
  } else if (ch === '+') { // shrine
    c.strokeStyle = '#fff3c4'; c.lineWidth = 3;
    c.beginPath(); c.arc(px + TILE / 2, py + TILE / 2, 17, 0, Math.PI * 2); c.stroke();
    text(c, '+', px + TILE / 2, py + TILE / 2 + 1, 30, '#fff3c4', 'center', true);
  } else if (ch === '=') { // bridge planks
    c.strokeStyle = 'rgba(60,36,14,0.6)'; c.lineWidth = 2;
    for (let i = 1; i < 4; i++) { c.beginPath(); c.moveTo(px, py + i * 16); c.lineTo(px + TILE, py + i * 16); c.stroke(); }
  } else if (ch === '^') {
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(px + 14, py + 44); c.lineTo(px + 31, py + 18); c.lineTo(px + 48, py + 44); c.stroke();
  }
  if (isDeep(state, x, y) || isFlooded(state, x, y)) {
    const deep = isDeep(state, x, y);
    c.fillStyle = deep ? 'rgba(16,92,120,0.55)' : 'rgba(24,120,150,0.62)';
    c.fillRect(px, py, TILE, TILE);
    c.strokeStyle = 'rgba(180,240,255,0.75)'; c.lineWidth = 2;
    for (let r2 = 0; r2 < 2; r2++) {
      c.beginPath();
      for (let i = 0; i <= TILE; i += 8) {
        const wy = py + 20 + r2 * 22 + Math.sin((px + i) / 14 + t / 380) * 2.5;
        i === 0 ? c.moveTo(px + i, wy) : c.lineTo(px + i, wy);
      }
      c.stroke();
    }
    if (!deep) text(c, 'FLOOD', px + TILE / 2, py + 10, 9.5, '#c9f4ff', 'center', true);
  }
}

export function renderBattle(c, view, t) {
  const state = view.state;
  backdrop(c, t);
  const shakeX = state.shake > 0 ? (Math.random() - 0.5) * state.shake : 0;
  c.save(); c.translate(shakeX, 0);

  // Top bar: title, objective, round + tide clock
  text(c, 'TIDELOCK WARDENS', 28, 34, 30, GOLD, 'left', true);
  text(c, state.map.name + ' — ' + objectiveText(state), 28, 68, 17, INK);
  const cur = currentUnit(state);
  text(c, 'ROUND ' + state.round + '/' + state.map.rounds, 1252, 30, 21, INK, 'right', true);
  const tideLabel = ['LOW', 'MUD DROWNS', 'CAUSEWAY DROWNS', 'ALL BUT HIGH STONE'][state.tide] || '';
  text(c, 'TIDE STEP ' + state.tide + ' · ' + tideLabel + (state.tide < 2 ? ' · climbs end of round ' + (state.round + (state.tideEvery - ((state.round - 1) % state.tideEvery)) - 1) : ''),
    1252, 58, 16, TEAL, 'right', true);
  // tide pips
  for (let i = 0; i < 3; i++) {
    c.fillStyle = i < state.tide ? '#2ea8c9' : '#17404e';
    rr(c, 1252 - 108 + i * 38, 74, 32, 12, 4); c.fill();
  }

  // Grid
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) drawTile(c, state, x, y, t);
  c.strokeStyle = GOLD; c.lineWidth = 2.5; c.strokeRect(OX - 2, OY - 2, W * TILE + 4, H * TILE + 4);

  // Move range (blue) + attack range from current tile (red) highlights
  if (view.reach && cur && cur.side === 'hero' && !view.ability) {
    for (const node of view.reach.values()) {
      if (node.x === cur.x && node.y === cur.y) continue;
      c.fillStyle = 'rgba(70,170,255,0.38)';
      c.fillRect(OX + node.x * TILE + 3, OY + node.y * TILE + 3, TILE - 6, TILE - 6);
      c.strokeStyle = 'rgba(160,220,255,0.8)'; c.lineWidth = 1.5;
      c.strokeRect(OX + node.x * TILE + 3, OY + node.y * TILE + 3, TILE - 6, TILE - 6);
    }
  }
  if (view.targetTiles) {
    for (const tt of view.targetTiles) {
      c.fillStyle = view.ability ? 'rgba(255,190,60,0.40)' : 'rgba(255,80,60,0.34)';
      c.fillRect(OX + tt.x * TILE + 5, OY + tt.y * TILE + 5, TILE - 10, TILE - 10);
      c.strokeStyle = view.ability ? GOLD : RED; c.lineWidth = 2;
      c.strokeRect(OX + tt.x * TILE + 5, OY + tt.y * TILE + 5, TILE - 10, TILE - 10);
    }
  }
  // Path preview to hovered tile
  if (view.path && view.path.length > 1) {
    c.strokeStyle = '#ffffff'; c.lineWidth = 3; c.setLineDash([6, 5]);
    c.beginPath();
    view.path.forEach((p, i) => { const { px, py } = tileCenter(p.x, p.y); i === 0 ? c.moveTo(px, py) : c.lineTo(px, py); });
    c.stroke(); c.setLineDash([]);
  }
  if (view.cursor) {
    c.strokeStyle = '#ffffff'; c.lineWidth = 2.5;
    c.strokeRect(OX + view.cursor.x * TILE + 1, OY + view.cursor.y * TILE + 1, TILE - 2, TILE - 2);
  }

  // Units
  for (const u of state.units) {
    if (!u.alive) continue;
    const { px, py } = tileCenter(u.x, u.y);
    const isCur = cur && u.id === cur.id;
    if (isCur) {
      c.strokeStyle = GOLD; c.lineWidth = 3;
      c.beginPath(); c.arc(px, py, 27 + Math.sin(t / 220) * 2.5, 0, Math.PI * 2); c.stroke();
      text(c, '▼', px, py - 40, 17, GOLD, 'center', true);
    }
    drawToken(c, px, py - 4, u, u.boss ? 25 : 21, u.acted && !isCur);
    // name plate + HP bar
    const label = u.boss ? u.name : u.name.split(' ')[0];
    c.font = '700 11.5px Georgia, serif';
    const tw = c.measureText(label).width + 10;
    c.fillStyle = u.side === 'hero' ? 'rgba(8,60,74,0.88)' : 'rgba(74,16,10,0.88)';
    rr(c, px - tw / 2, py + 16, tw, 15, 4); c.fill();
    text(c, label, px, py + 24, 11.5, INK, 'center', true);
    c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(px - 22, py - 34, 44, 6);
    c.fillStyle = u.hp / u.maxHp > 0.35 ? '#5ad95a' : '#ff5a4a';
    c.fillRect(px - 22, py - 34, 44 * Math.max(0, u.hp / u.maxHp), 6);
    text(c, u.hp + '', px + 30, py - 31, 12, INK, 'left', true);
    if (u.shield > 0) text(c, '🛡' + u.shield, px - 30, py - 31, 12, TEAL, 'right', true);
    if (u.rooted > 0) text(c, 'ROOTED', px, py - 46, 10.5, '#9ad94f', 'center', true);
  }
  // Floaters
  for (const f of state.floaters) {
    const { px, py } = tileCenter(f.x, f.y);
    c.globalAlpha = Math.max(0, 1 - f.t / 60);
    text(c, f.text, px, py - 44 - f.t * 0.9, 21, f.color, 'center', true);
    c.globalAlpha = 1;
  }
  c.restore();

  renderSidePanel(c, view, t);
  // Bottom log strip
  c.fillStyle = PANEL; rr(c, 28, 682, 744, 104, 10); c.fill();
  c.strokeStyle = '#2a5a6a'; c.stroke();
  state.log.slice(-4).forEach((line, i) => text(c, line, 44, 706 + i * 21, 15.5, i === 3 ? INK : DIM));
  text(c, 'Click blue tile = move · red foe = attack · 1-3 abilities · G work gate · Space wait · H help',
    400, 772, 13.5, '#7fa8b3', 'center');
}

function renderSidePanel(c, view, t) {
  const state = view.state, cur = currentUnit(state);
  const X = 796, W2 = 456;
  c.fillStyle = PANEL; rr(c, X, OY, W2, 678, 12); c.fill();
  c.strokeStyle = '#2a5a6a'; c.lineWidth = 1.5; c.stroke();

  // Turn order queue (initiative by speed)
  text(c, 'TURN ORDER', X + 18, OY + 24, 16, GOLD, 'left', true);
  text(c, 'fastest acts first', X + W2 - 18, OY + 24, 13, DIM, 'right');
  const queue = state.order.filter((u) => u.alive);
  queue.slice(0, 12).forEach((u, i) => {
    const qx = X + 34 + i * 36, qy = OY + 62;
    const isCur = cur && u.id === cur.id;
    if (isCur) { c.strokeStyle = GOLD; c.lineWidth = 3; c.beginPath(); c.arc(qx, qy, 19, 0, Math.PI * 2); c.stroke(); }
    drawToken(c, qx, qy, u, 15, u.acted && !isCur);
    c.fillStyle = u.side === 'hero' ? TEAL : RED;
    c.fillRect(qx - 13, qy + 19, 26, 4);
  });

  // Current unit card
  let y = OY + 112;
  if (cur) {
    drawToken(c, X + 40, y + 26, cur, 24, false);
    text(c, cur.name.toUpperCase() + (cur.side === 'hero' ? ' — YOUR MOVE' : ' — RAIDERS ACT'), X + 78, y + 14, 19,
      cur.side === 'hero' ? GOLD : RED, 'left', true);
    const terr = tileAt(state, cur.x, cur.y);
    text(c, 'HP ' + cur.hp + '/' + cur.maxHp + (cur.shield ? '  shield ' + cur.shield : '') +
      '  ATK ' + (cur.atk + cur.atkBuff) + '  DEF ' + cur.def + '  MOVE ' + cur.move + '  RNG ' + cur.range,
      X + 78, y + 40, 15.5, INK);
    text(c, 'Standing on: ' + terr.name + ' (height ' + terr.elev + (terr.cover ? ', cover ' + terr.cover : '') + ')' +
      (isFlooded(state, cur.x, cur.y) ? ' — FLOODED, -2 HP at round end!' : ''),
      X + 78, y + 62, 14.5, isFlooded(state, cur.x, cur.y) ? RED : DIM);
    y += 86;
  }

  // Forecast vs hovered/selected foe
  const foe = view.forecastFoe;
  if (cur && cur.side === 'hero' && foe && foe.alive) {
    const f = forecast(state, cur, foe, view.ability && view.ability.kind === 'strike' ? view.ability.power : undefined);
    c.fillStyle = 'rgba(74,16,10,0.85)'; rr(c, X + 18, y, W2 - 36, 92, 10); c.fill();
    c.strokeStyle = RED; c.stroke();
    text(c, 'FORECAST — ' + cur.name + ' → ' + foe.name, X + 34, y + 20, 16, '#ffb0a0', 'left', true);
    text(c, 'Hit ' + f.hit + '%   Damage ' + f.dmg + '   ' + foe.name + ' HP ' + foe.hp + ' → ' + Math.max(0, foe.hp - f.dmg) +
      (f.dmg >= foe.hp ? '  LETHAL!' : ''), X + 34, y + 46, 16.5, INK, 'left', true);
    text(c, (f.cover ? 'Cover -' + f.cover + '% hit. ' : '') + (f.elevDiff > 0 ? 'High ground +' + f.elevDiff + ' dmg. ' : '') +
      (f.counter !== null ? 'Counterattack: ' + f.counter + ' back.' : 'No counterattack.'),
      X + 34, y + 70, 14.5, DIM);
    y += 104;
  } else if (view.hoverInfo) {
    y = wrap(c, view.hoverInfo, X + 18, y + 12, W2 - 36, 15, DIM, 20) + 6;
  }

  // Ability + action buttons (positions computed in main, drawn here)
  view.buttons.forEach((b) => drawButton(c, b, t));

  // Squad / foe strength
  const heroes = state.units.filter((u) => u.alive && u.side === 'hero');
  const foes = state.units.filter((u) => u.alive && u.side === 'foe');
  text(c, 'Wardens standing: ' + heroes.length + '   Raiders standing: ' + foes.length +
    (foes.some((f) => f.boss) ? '   Boss HP: ' + foes.find((f) => f.boss).hp : ''),
    X + 18, OY + 652, 15.5, INK, 'left', true);
  void dist;
}

export function renderOverlay(c, view, t) {
  c.fillStyle = 'rgba(3,16,22,0.72)'; c.fillRect(0, 0, 1280, 800);
  const state = view.state;
  if (view.help) {
    c.fillStyle = PANEL; rr(c, 290, 110, 700, 580, 14); c.fill();
    c.strokeStyle = GOLD; c.lineWidth = 2; c.stroke();
    text(c, 'HOW TO PLAY', 640, 150, 34, GOLD, 'center', true);
    const lines = [
      'Units act in TURN ORDER (speed), heroes and raiders interleaved.',
      'On your warden: click a BLUE tile to move, a RED raider to attack,',
      'or press 1-3 for an ability, then click its target.',
      'THE TIDE climbs one step every second round. Tiles at or below the',
      'tide step FLOOD: wading costs +2 move and flooded units lose 2 HP',
      'at round end. Deep channels drown for 8. High stone never floods.',
      'Stand beside a SLUICE GATE and press G (or the button) to open it',
      'and drain the tide back one step. Shove and drag foes into the',
      'flood, root them where the water will take them, hold the shrine.',
      'Cover (reeds, high stone) cuts enemy hit chance; attacking from',
      'higher ground adds damage. Forecasts show hit %, damage, counter.',
      'Win each map before its round limit. Six maps end the campaign.',
    ];
    lines.forEach((l, i) => text(c, l, 640, 196 + i * 30, 17.5, INK, 'center'));
    text(c, 'Press H or click to close', 640, 640, 16, DIM, 'center');
    return;
  }
  if (state && state.winner) {
    const won = state.winner === 'hero';
    text(c, won ? 'THE CAUSEWAY HOLDS' : 'THE TIDE TAKES ALL', 640, 300, 52, won ? GOLD : RED, 'center', true);
    text(c, state.endText || '', 640, 352, 21, INK, 'center');
    text(c, 'Map ' + (state.mapIndex + 1) + ' of ' + MAPS.length + ' · finished in round ' + state.round +
      ' · wardens standing: ' + state.units.filter((u) => u.alive && u.side === 'hero').length,
      640, 390, 17, DIM, 'center');
    view.buttons.forEach((b) => drawButton(c, b, t));
  }
}
export { TERRAIN };
