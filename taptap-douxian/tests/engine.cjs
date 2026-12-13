const assert=require('node:assert/strict');
const E=require('../src/engine.js');
function realmInvariant(s){const ids=s.hands.flat().concat(s.boards.flat(2),s.stock);assert.equal(ids.length,52);assert.equal(new Set(ids).size,52);assert.equal(s.scores.reduce((a,b)=>a+b,0),0);}
// Realm ordering differs by zone, same-suit consecutive cards strongest.
const R=(r,s=0)=>r===2?48+s:(r-3)*4+s;
assert(E.compareRealm(E.realmEval([R(7),R(7,1)],0),E.realmEval([R(13),R(12,1)],0))>0);
assert(E.compareRealm(E.realmEval([R(12),R(11),R(10)],1),E.realmEval([R(14),R(14,1),R(14,2)],1))>0);
assert.equal(E.realmEval([R(14),R(2)],0).order[0],2);
assert.equal(E.realmEval([R(14),R(2),R(3)],1).order[0],3);
assert.equal(E.realmEval([R(14),R(2),R(3),R(4),R(5)],2).order[0],5);
assert.equal(E.realmEval([R(13),R(14),R(2)],1).label,'同花');
assert.equal(E.compareRealm(E.realmEval([R(10),R(10,1)],0),E.realmEval([R(10,2),R(10,3)],0)),0);
// Rebuilding returns the cards; promoted cards cannot be removed.
{const s=E.newRealm(45);for(let p=0;p<4;p++)E.autoArrange(s,p);E.reveal(s);E.ascend(s);realmInvariant(s);const id=s.boards[0][1][0];assert.equal(E.take(s,0,id,1),false);E.discardRealm(s,[[],[],[],[]]);realmInvariant(s);}
// Tapping a realm slot can suggest the strongest exact hand for that zone.
{const s=E.newRealm(19),hint=E.realmHint(s,0,0),shown=E.realmEval(hint,0);assert.equal(hint.length,2);assert(hint.every(id=>s.hands[0].includes(id)));for(let i=0;i<s.hands[0].length;i++)for(let j=i+1;j<s.hands[0].length;j++)assert(E.compareRealm(shown,E.realmEval([s.hands[0][i],s.hands[0][j]],0))>=0);E.put(s,0,hint,0);const rest=E.realmHint(s,0,1);assert.equal(rest.length,3);assert(rest.every(id=>s.hands[0].includes(id)));realmInvariant(s);}
// 得证大道 / 隐忍渡劫 return all ten board cards, skip discard/draw, and start the next layout with 13 cards.
{const s=E.newRealm(81);for(let p=0;p<4;p++)E.autoArrange(s,p,1);E.reveal(s);E.ascend(s);E.discardRealm(s,[[],[],[],[]]);for(let p=0;p<4;p++)E.autoArrange(s,p,1);E.reveal(s);s.resets=['得证大道',null,'隐忍渡劫',null];E.ascend(s);assert.deepEqual(s.hands.map(x=>x.length),[13,3,13,3]);assert.deepEqual(s.boards.map(b=>b.flat().length),[0,5,0,5]);assert.throws(()=>E.discardRealm(s,[[s.hands[0][0]],[],[],[]]),/无需弃牌/);E.discardRealm(s,[[],[],[],[]]);assert.deepEqual(s.hands.map(x=>x.length),[13,8,13,8]);for(let p=0;p<4;p++){E.autoArrange(s,p,1);assert(E.realmReady(s,p));}assert.deepEqual(s.hands.map(x=>x.length),[3,3,3,3]);realmInvariant(s);}
// Identical three-realm matchups must settle identically in rounds two and four.
{const base=E.newRealm(246);for(let p=0;p<4;p++)E.autoArrange(base,p,1);E.reveal(base);E.ascend(base);E.discardRealm(base,[[],[],[],[]]);for(let p=0;p<4;p++)E.autoArrange(base,p,1);const r2=E.copy(base),r4=E.copy(base);r2.round=2;r4.round=4;E.reveal(r2);E.reveal(r4);assert.equal(r2.results.at(-1).multiplier,1);assert.equal(r4.results.at(-1).multiplier,1);assert.deepEqual(r4.results.at(-1).delta,r2.results.at(-1).delta);realmInvariant(r2);realmInvariant(r4);}
let resets=0;console.time('simulations');
for(let n=0;n<300;n++){
  const s=E.newRealm(n+77);realmInvariant(s);
  for(let r=1;r<=4;r++){
    assert.equal(s.round,r);
    for(let p=0;p<4;p++){E.autoArrange(s,p,n<6?2:0);assert(E.realmReady(s,p));realmInvariant(s);}
    E.reveal(s);realmInvariant(s);resets+=s.resets.filter(Boolean).length;
    const frozen=E.copy(s);assert.throws(()=>E.reveal(s));assert.deepEqual(s,frozen);
    E.ascend(s);realmInvariant(s);
    if(r<4){const choices=[0,1,2,3].map(p=>s.resets[p]?[]:n%2===0?s.hands[p].slice():E.aiDiscard(s,p));E.discardRealm(s,choices);realmInvariant(s);}
  }
  assert.equal(s.phase,'over');
}
console.timeEnd('simulations');console.log(JSON.stringify({realmGames:300,resetTriggers:resets,status:'PASS'}));
