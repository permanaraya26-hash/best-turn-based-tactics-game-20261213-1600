// Enemy AI: healers mend, bosses hunt, raiders seek high dry ground and soft targets.
import { reachableTiles, attackTilesFrom, forecast, performAttack, healUnit, isFlooded, tileAt, dist, log, key, distanceField } from './engine.js';

function scoreTile(state, foe, x, y, target, field) {
  const pathD = field.get(key(x, y));
  let s = -(pathD === undefined ? 40 : pathD) * 3;
  s += tileAt(state, x, y).elev * 4;              // prefer high ground
  s += tileAt(state, x, y).cover / 5;             // prefer cover
  if (isFlooded(state, x, y)) s -= 18;            // never end a turn drowning
  return s;
}

// Play one foe's whole turn: maybe heal, move to the best tile, then strike.
export function playFoeTurn(state, foe) {
  if (!foe.alive || state.winner) return;
  const heroes = state.units.filter((u) => u.alive && u.side === 'hero');
  if (!heroes.length) return;

  if (foe.healer) {
    const hurt = state.units.filter((u) => u.alive && u.side === 'foe' && u.hp < u.maxHp - 6 && dist(foe, u) <= 3)
      .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
    if (hurt) { healUnit(state, hurt, 10); log(state, foe.name + ' mends ' + hurt.name + '.'); return; }
  }

  // Weakest reachable hero is the prey; bosses prefer the nearest.
  const target = [...heroes].sort((a, b) =>
    (foe.boss ? dist(foe, a) - dist(foe, b) : a.hp - b.hp) || dist(foe, a) - dist(foe, b))[0];

  const reach = reachableTiles(state, foe);
  const field = distanceField(state, foe, target.x, target.y);
  let best = null;
  for (const node of reach.values()) {
    const canHit = attackTilesFrom(node.x, node.y, foe.range)
      .some((t) => t.x === target.x && t.y === target.y);
    let s = scoreTile(state, foe, node.x, node.y, target, field) + (canHit ? 60 : 0);
    if (canHit) s += forecast(state, { ...foe, x: node.x, y: node.y }, target).hit / 4;
    if (!best || s > best.s) best = { node, s, canHit };
  }
  if (best && (best.node.x !== foe.x || best.node.y !== foe.y)) {
    foe.x = best.node.x; foe.y = best.node.y; foe.moved = true;
  }
  // Strike the best target in range from the final tile (kill > damage > hit).
  const inRange = heroes.filter((h) => dist(foe, h) <= foe.range && dist(foe, h) >= 1);
  if (inRange.length) {
    const prey = inRange.sort((a, b) => {
      const fa = forecast(state, foe, a), fb = forecast(state, foe, b);
      return (fb.dmg >= b.hp ? 100 : fb.dmg) - (fa.dmg >= a.hp ? 100 : fa.dmg);
    })[0];
    performAttack(state, foe, prey);
  } else if (best && !best.canHit) {
    log(state, foe.name + ' advances through the ' + (isFlooded(state, foe.x, foe.y) ? 'flood' : 'mud') + '.');
  }
}
