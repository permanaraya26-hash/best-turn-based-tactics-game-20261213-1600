// Deterministic screenshot states (?shot=cover|forecast|map|boss), real game states.
import { newBattle, reachableTiles, attackTilesFrom, currentUnit } from './engine.js';

export function setupShot(app, shot) {
  app.squad = ['warden', 'harpooner', 'sluicewright', 'diver', 'bellringer'];
  if (shot === 'map') {
    app.screen = 'campaign'; app.mapIndex = 2; return;
  }
  if (shot === 'boss') {
    app.screen = 'battle'; app.mapIndex = 5;
    app.state = newBattle(5, app.squad, 777);
    const s = app.state;
    s.tide = 1; s.round = 4;
    // Mid-battle: wardens advanced to the bridges, boss in range of the harpooner.
    const pos = [[4, 4], [5, 3], [4, 5], [6, 4], [3, 4]];
    s.units.filter((u) => u.side === 'hero').forEach((u, i) => { u.x = pos[i][0]; u.y = pos[i][1]; });
    const boss = s.units.find((u) => u.boss); boss.x = 8; boss.y = 4; boss.hp = 41;
    s.log.push('THE TIDE CLIMBS to step 1 — low ground drowns!');
    s.log.push('Harpooner hooks MOTHER OF TIDES for 5.');
    app.refreshTurn();
    return;
  }
  // cover + forecast: map 2 sluice yard, tide up, warden selected mid-advance.
  app.screen = 'battle'; app.mapIndex = 1;
  app.state = newBattle(1, app.squad, 4242);
  const s = app.state;
  s.tide = 1; s.round = 3;
  const pos = [[6, 2], [3, 2], [3, 6], [6, 6], [2, 4]];
  s.units.filter((u) => u.side === 'hero').forEach((u, i) => { u.x = pos[i][0]; u.y = pos[i][1]; });
  const foePos = [[8, 3], [9, 2], [8, 6], [9, 6], [7, 2], [10, 4]];
  s.units.filter((u) => u.side === 'foe').forEach((u, i) => { u.x = foePos[i][0]; u.y = foePos[i][1]; });
  s.units.find((u) => u.side === 'foe').hp = 13;
  s.log.push('THE TIDE CLIMBS to step 1 — low ground drowns!');
  s.log.push('Sluicewright opens the sluice — tide falls to step 1.');
  // Force the warden to be the acting unit so move + attack ranges show.
  const warden = s.units.find((u) => u.kindId === 'warden');
  s.order = [warden, ...s.units.filter((u) => u !== warden && u.alive).sort((a, b) => b.speed - a.speed)];
  s.turnIdx = 0;
  app.refreshTurn();
  if (shot === 'forecast') {
    const foe = s.units.find((u) => u.side === 'foe' && Math.abs(u.x - warden.x) + Math.abs(u.y - warden.y) <= warden.range + 3);
    app.forecastFoe = s.units.filter((u) => u.side === 'foe')
      .sort((a, b) => (Math.abs(a.x - warden.x) + Math.abs(a.y - warden.y)) - (Math.abs(b.x - warden.x) + Math.abs(b.y - warden.y)))[0];
    void foe;
  }
  void reachableTiles; void attackTilesFrom; void currentUnit;
}
