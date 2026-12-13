const assert=require("node:assert/strict");
const E=require('../engine.js'),H=require('../heroes.js'),study=require('../study.js').ParlorStudy;
const day=H.today(Date.parse("2026-12-12T16:00:00Z"));
assert.equal(day,H.today(Date.parse("2026-12-13T15:59:59Z")));
assert.notEqual(H.dailySeed(day),H.dailySeed(day+1));
assert.deepEqual(E.newRealm(H.dailySeed(day)),E.newRealm(H.dailySeed(day)));
const t=day*86400000;
assert.equal([3,4,5].filter(i=>H.unlock(i,{},true,t)).length,1);
assert.equal([3,4,5].filter(i=>H.unlock(i,{},false,t)).length,0);
for(const i of [3,4,5]){
 const prefs={journey:{wins:3,runs:5,games:10,rent:{[i]:t+86400000}}};
 assert.equal(H.unlock(i,prefs,true,t),'已修成');
 assert.equal(H.unlock(i,prefs,false,t),'24 小时');
 assert(!H.unlock(i,prefs,false,t+86400000));
}
const mixed=[{score:1},{lane:'magic',score:2},{lane:'daily',day,score:3}];
assert.equal(H.group(mixed,'classic').length,1);
assert.equal(H.group(mixed,'magic').length,1);
assert.equal(H.group(mixed,'daily',day+1).length,0);
function invariant(g){
 const deck=g.hands.flat().concat(g.boards.flat(2),g.stock);
 assert.deepEqual(deck.sort((a,b)=>a-b),Array.from({length:52},(_,i)=>i));
 assert.equal(g.scores.reduce((a,b)=>a+b),0);
 assert.equal(g.casts.length,new Set(g.casts.map(x=>x.seat)).size);
}
let blocks=0,rewinds=0,games=0;
for(let id=0;id<6;id++)for(let seed=1;seed<=18;seed++){
 let g=E.newRealm(seed);H.init(g,id);assert.equal(new Set(g.party).size,4);
 for(let i=1;i<=4;i++){
   if(i===1&&seed%2||i===2&&seed%2===0){
     const top=H.choices(g);
     if(top.length){
       const n=id===4?2:1;
       assert.throws(()=>H.swap(g,0,[],top));
       H.swap(g,0,g.hands[0].slice(0,n),top.slice(0,n));
       assert(!H.choices(g).length);
     }
   }
   if(i>1)E.discardRealm(g,[[],...[1,2,3].map(p=>E.aiDiscard(g,p))]);
   const scores=g.scores.slice();invariant(g);
   E.autoArrange(g,0,1);H.commit(g,1);invariant(g);
   if(H.canRewind(g)&&i===seed%4+1){
     const boards=E.copy(g.boards.slice(1));
     H.rewind(g);rewinds++;invariant(g);
     assert.deepEqual(g.scores,scores);
     E.autoArrange(g,0,1);H.commit(g,1);invariant(g);
     assert.deepEqual(g.boards.slice(1),boards);assert.throws(()=>H.rewind(g));
   }
   const r=g.results[i-1];
   if(r.block){blocks++;const b=r.block;assert.equal(g.party[b.seat],1);assert.equal(r.values[b.from][b.z].label,'同花');}
   r.reserve=g.hands[0].slice();r.lockedCards=g.locked[0].flat();
   E.ascend(g);
 }
 assert.equal(g.phase,'over');assert.equal(g.results.length,4);
 const prefs={};H.earn(g,prefs,true);assert.equal(prefs.journey.mastery[id],1);
 study.snapshot(g).forEach(s=>study.create(E,s));games++;
}
assert(blocks>0&&rewinds===18);
console.log({games,blocks,rewinds});
