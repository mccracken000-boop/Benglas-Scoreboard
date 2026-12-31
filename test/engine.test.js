const test = require('node:test'), assert = require('node:assert/strict');
const E = require('../js/engine.js'), L = require('../js/live.js');
const start = () => E.newGame({ away: 'STL', home: 'CHC' });
const play = (g, ...a) => a.reduce((s, x) => E.apply(s, x), g);
const at = (inn, half, a, h) => { const g = start(); g.inn = inn; g.half = half; g.sides[0].R = a; g.sides[1].R = h; g.line = [Array(inn).fill(0), Array(half ? inn : inn - 1).fill(0)]; return g; };

test('four balls walk the batter and force in a run when loaded', () => {
  let g = play(start(), '1b', '1b', '1b');           // runner from second scores on the third single
  assert.equal(g.sides[0].R, 1);
  g = play(start(), 'hbp', 'hbp', 'hbp', 'ball', 'ball', 'ball', 'ball');
  assert.equal(g.sides[0].R, 1); assert.ok(g.bases.every(b => b !== null)); assert.equal(g.b, 0);
});
test('walk with a runner on second does not advance that runner', () => {
  assert.deepEqual(play(start(), '2b', 'hbp').bases, [1, 0, null]);
});
test('fouls never make strike three; strikeouts retire the side', () => {
  let g = play(start(), 'foul', 'foul', 'foul', 'foul');
  assert.equal(g.s, 2); assert.equal(g.o, 0);
  g = play(g, 'strike', ...Array(6).fill('strike'));
  assert.equal(g.half, 1); assert.equal(g.o, 0);
});
test('grand slam scores four and raises the event', () => {
  const g = play(start(), 'hbp', 'hbp', 'hbp', 'hr');
  assert.equal(g.line[0][0], 4); assert.equal(g.event.runs, 4); assert.equal(g.sides[0].lineup[3].rbi, 4);
});
test('inning-ending double play scores nobody', () => {
  let g = play(start(), '3b', 'hbp', 'out', 'dp');
  assert.equal(g.sides[0].R, 0); assert.equal(g.half, 1);
});
test('home team leading after the top of the ninth does not bat', () => {
  const g = play(at(9, 0, 1, 2), 'out', 'out', 'out');
  assert.equal(g.status, 'final'); assert.equal(g.line[1][8], 'X');
});
test('walk-off hit counts only the winning run, walk-off homer counts all', () => {
  let g = at(9, 1, 2, 2); g.bases = [0, 1, 2]; g.sides[1].up = 3;
  assert.equal(E.apply(g, '2b').sides[1].R, 3);
  const h = E.apply(g, 'hr'); assert.equal(h.sides[1].R, 6); assert.equal(h.status, 'final'); assert.ok(h.event);
});
test('tie goes to extras with a runner on second', () => {
  const g = play(at(9, 1, 2, 2), 'out', 'out', 'out');
  assert.equal(g.inn, 10); assert.equal(g.half, 0); assert.deepEqual(g.bases, [null, 8, null]);
});
test('500 simulated games keep line score, totals and RBI consistent', () => {
  for (let i = 0; i < 500; i++) {
    const g = E.simulateTo(start(), 99, 0, E.rng(i));
    assert.equal(g.status, 'final');
    g.sides.forEach((s, k) => {
      assert.equal(s.R, g.line[k].reduce((a, v) => a + (v === 'X' ? 0 : v), 0));
      assert.equal(s.H, s.lineup.reduce((a, p) => a + p.h, 0));
      assert.ok(s.lineup.reduce((a, p) => a + p.rbi, 0) <= s.R);
    });
    assert.notEqual(g.sides[0].R, g.sides[1].R);
  }
});
test('live feed maps to a board state', () => {
  const pl = (id, n, f) => ({ person: { id, fullName: f }, jerseyNumber: n, position: { abbreviation: 'SS' }, stats: { batting: { atBats: 2, hits: 1 }, pitching: { numberOfPitches: 61 } } });
  const g = L.fromFeed({
    gameData: { status: { abstractGameState: 'Live', detailedState: 'In Progress' }, teams: { away: { id: 138 }, home: { id: 112 } }, venue: { name: 'Wrigley Field' }, datetime: {}, weather: { temp: '71', condition: 'Sunny' } },
    liveData: {
      linescore: { currentInning: 2, isTopInning: true, balls: 3, strikes: 1, outs: 2, innings: [{ away: { runs: 1 }, home: { runs: 0 } }, { away: { runs: 0 }, home: {} }], teams: { away: { runs: 1, hits: 2, errors: 0 }, home: { runs: 0, hits: 0, errors: 1 } }, offense: { batter: { id: 1 }, second: { fullName: 'A Runner' } }, defense: { pitcher: { id: 2 } } },
      boxscore: { teams: { away: { battingOrder: [9, 1], players: { ID1: pl(1, '7', 'Test Batter'), ID9: pl(9, '4', 'Other Guy') }, pitchers: [] }, home: { battingOrder: [], players: { ID2: pl(2, '33', 'Test Arm') }, pitchers: [2] } } },
      plays: { allPlays: [{ result: { description: 'Homers.', eventType: 'home_run', rbi: 1 }, about: { atBatIndex: 4, isTopInning: true }, matchup: { batter: { fullName: 'Test Batter' } } }] }
    }
  });
  assert.equal(g.sides[0].team, 'STL'); assert.equal(g.sides[0].up, 1); assert.equal(g.sides[1].pitcher.name, 'Arm');
  assert.equal(g.sides[1].pitcher.pitches, 61); assert.deepEqual(g.line, [[1, 0], [0, null]]);
  assert.deepEqual(g.bases, [null, 'Runner', null]); assert.equal(g.event.id, 'p4');
});
test('a finished live game shows an empty count and bases', () => {
  const g = L.fromFeed({
    gameData: { status: { abstractGameState: 'Final', detailedState: 'Final' }, teams: { away: { id: 158 }, home: { id: 139 } } },
    liveData: { linescore: { currentInning: 9, isTopInning: false, balls: 2, strikes: 1, outs: 3, innings: [], offense: { first: { fullName: 'A Runner' } } } }
  });
  assert.deepEqual([g.b, g.s, g.o, ...g.bases], [0, 0, 0, null, null, null]);
});
