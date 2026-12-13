const assert=require('node:assert/strict');
const E=require('../engine.js');
global.window={Parlor:E};
require('../landlord.js');
delete global.window;
const ids=(ranks)=>{const counts={};return ranks.map(r=>r>=16?r+36:(r-3)*4+(counts[r]=(counts[r]||0)+1)-1);};
function ddInvariant(s){const ids=s.hands.flat().concat(s.played.flat(),s.landlord===null?s.bottom:[]);assert.equal(ids.length,54);assert.equal(new Set(ids).size,54);}
function realmInvariant(s){const ids=s.hands.flat().concat(s.boards.flat(2),s.stock);assert.equal(ids.length,52);assert.equal(new Set(ids).size,52);assert.equal(s.scores.reduce((a,b)=>a+b,0),0);}
const cases=[[[3],'single'],[[3,3],'pair'],[[3,3,3],'triple'],[[3,3,3,4],'triple1'],[[3,3,3,4,4],'triple2'],[[3,4,5,6,7],'straight'],[[3,3,4,4,5,5],'pairs'],[[3,3,3,4,4,4],'plane'],[[3,3,3,4,4,4,5,6],'plane1'],[[3,3,3,4,4,4,5,5],'plane1'],[[3,3,3,4,4,4,5,5,6,6],'plane2'],[[3,3,3,3,4,5],'four1'],[[3,3,3,3,4,4],'four1'],[[3,3,3,3,4,4,5,5],'four2'],[[3,3,3,3],'bomb'],[[16,17],'rocket']];
for(const [r,t]of cases)assert.equal(E.classify(ids(r))?.type,t,`${r} should be ${t}`);
for(const r of [[11,12,13,14,15],[3,3,4,4],[3,3,3,4,4,4,5],[3,3,3,3,4,4,4,5],[3,4,5,7,8]])assert.equal(E.classify(ids(r)),null,`invalid ${r}`);
assert.equal(E.classify([0,0]),null);
assert(E.beats(E.classify(ids([4,4,4,4])),E.classify(ids([14,14,14,15]))));
assert(!E.beats(E.classify(ids([3,3,3,4])),E.classify(ids([3,4,5,6,7]))));
const compare=(a,b)=>E.beats(E.classify(ids(a)),E.classify(ids(b)));
assert(compare([4,4,4,5],[3,3,3,15]));assert(!compare([4,4],[3]));
const flightTarget=E.classify(ids([3,3,3,4,4,4,5,5,5,7,8,9]));
const ambiguous=ids([4,4,4,5,5,5,6,6,6,7,7,7]);
assert.equal(E.classify(ambiguous).type,'plane');
assert.equal(E.classify(ambiguous,flightTarget).type,'plane1');
assert(E.moves(ambiguous,flightTarget).some(m=>m.n===12));
// Generated legal actions agree with exhaustive subset classification for random 9-card hands.
for(let seed=1;seed<=150;seed++){
  const hand=E.shuffle(E.deck(),E.rng(seed)).slice(0,9),generated=new Set(E.moves(hand).map(m=>m.cards.map(E.rank).sort((a,b)=>a-b).join(',')));
  for(let mask=1;mask<1<<hand.length;mask++){const a=hand.filter((_,i)=>mask>>i&1);if(E.classify(a))assert(generated.has(a.map(E.rank).sort((a,b)=>a-b).join(',')),'missing generated action');}
}
// Two passes return the lead without losing any cards.
{const s=E.newDD(42);for(let i=0;i<3;i++)E.bid(s,s.turn,i===0);E.doubleDD(s,false);const leader=s.turn;E.play(s,leader,[s.hands[leader].at(-1)]);E.play(s,s.turn,[]);E.play(s,s.turn,[]);assert.equal(s.turn,leader);assert.equal(s.last,null);assert.throws(()=>E.play(s,leader,[]));ddInvariant(s);}
// Farmer doubles are independent settlement factors; spring and counter-spring.
function finishFixture(landlordWin){const s=E.newDD(7);s.phase='play';s.landlord=0;s.turn=landlordWin?0:1;s.hands=[[0],[4],[8]];s.doubles=[2,2,1];s.bidFactor=2;s.playCounts=landlordWin?[1,0,0]:[1,0,0];E.play(s,s.turn,[s.hands[s.turn][0]]);assert(s.spring);assert.equal(s.scores.reduce((a,b)=>a+b,0),0);assert.deepEqual(s.scores,landlordWin?[240,-160,-80]:[-240,160,80]);}
finishFixture(true);finishFixture(false);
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
const total=Number(process.env.PARLOR_SIMULATIONS||10000);let ddWins=[0,0,0],resets=0;
console.time('simulations');
for(let n=0;n<total;n++){
  const s=E.newDD(n+871);let actions=0;
  while(s.phase==='bid'){E.bid(s,s.turn,s.candidate===null||((n+s.turn)%3===0));assert(++actions<10);}
  E.doubleDD(s,n%2===0,n%3===0?1:0);ddInvariant(s);
  while(s.phase==='play'){const p=s.turn,m=E.aiMove(E.ddView(s,p),n<30?2:n<300?1:0);E.play(s,p,m);ddInvariant(s);assert(++actions<500,'game must finish');}
  assert.equal(s.phase,'over');assert.equal(s.scores.reduce((a,b)=>a+b,0),0);ddWins[s.winner]++;
  if(n%1000===999)console.log(`DD ${n+1}/${total}`);
}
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
console.timeEnd('simulations');console.log(JSON.stringify({ddGames:total,ddWins,realmGames:300,resetTriggers:resets,status:'PASS'}));
