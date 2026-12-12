const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const E = require('../../card-parlor/engine.js');
const { ParlorStudy } = require('../../card-parlor/study.js');
vm.runInNewContext(fs.readFileSync('card-parlor/landlord.js', 'utf8'), { window: { Parlor: E } });
const sum = scores => scores.reduce((a, b) => a + b, 0);
function verifyRealmDeck(s) {
  const all = s.hands.flat().concat(s.boards.flat(2), s.stock);
  assert.equal(all.length, 52);
  assert.equal(new Set(all).size, 52);
}
for (let seed = 1; seed <= 12; seed++) {
  const game = E.newRealm(seed);
  for (let round = 1; round <= 4; round++) {
    assert.equal(game.round, round);
    verifyRealmDeck(game);
    for (let seat = 0; seat < 4; seat++) E.autoArrange(game, seat);
    verifyRealmDeck(game);
    E.reveal(game);
    const result = game.results.at(-1);
    assert.equal(sum(result.delta), 0);
    assert.equal(result.pairs.length, 6);
    assert.equal(sum(game.scores), 0);
    const before = JSON.stringify(game);
    const lab = ParlorStudy.create(E, ParlorStudy.snapshot(game).at(-1));
    lab.suggest();
    assert.equal(lab.view().base.total, result.delta[0]);
    assert(lab.view().trial.total >= result.delta[0]);
    assert.equal(JSON.stringify(game), before);
    E.ascend(game);
    if (round < 4) E.discardRealm(game, [[], [], [], []]);
  }
  assert.equal(game.phase, 'over');
  const dd = E.newDD(seed);
  assert.equal(new Set(dd.hands.flat().concat(dd.bottom)).size, 54);
  for (let i = 0; dd.phase === 'bid' && i < 5; i++) E.bid(dd, dd.turn, dd.turn === 0);
  E.doubleDD(dd, false);
  for (let i = 0; dd.phase === 'play' && i < 200; i++) {
    const hand = E.aiMove(E.ddView(dd, dd.turn), 1);
    E.play(dd, dd.turn, hand);
  }
  assert.equal(dd.phase, 'over');
  assert.equal(sum(dd.scores), 0);
}
console.log('PASS 12 complete deals per mode, card counts, scoring and study isolation');
