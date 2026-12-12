import {ev,send,wait,click,size,patch,shot,close,errors,state} from './browser.mjs';
import E from '../../card-parlor/engine.js';
import assert from 'node:assert/strict';
const packed=!!process.env.PARLOR_TEST_URL;
try{
await send('Page.navigate',{url:process.env.PARLOR_TEST_URL||'http://127.0.0.1:8793/'});await wait(500);
const games=[];for(let seed=1;seed<=24;seed++){let s=E.newRealm(seed);for(let i=0;i<2;i++){for(let p=0;p<4;p++)E.autoArrange(s,p);E.reveal(s);if(!i){E.ascend(s);E.discardRealm(s,[[],[],[],[]]);}}games.push(s);}
const cases=await ev('('+function(games){
 const cases={};
 games.forEach((s,i)=>{const r=s.results[1];for(let z=0;z<3;z++){
 const actions=ParlorBattle.plan(r,z,true),pairs=actions.flatMap(a=>a.pairs);
 if(new Set(pairs).size!==6||pairs.length!==6)throw Error('missing comparison');
 for(let p=0;p<4;p++)if(actions.reduce((n,a)=>n+(a.net[p]||0),0)!==r.zoneDeltas[z][p])throw Error('bad net');
 actions.forEach((a,k)=>{const key=a.targets.length; if(!cases[key]||a.winner===0&&a.info?.level>=3)cases[key]=[i,z*9+k+2,a.winner,a.info?.key];});
 }});return cases;
}.toString()+')('+JSON.stringify(games)+')');console.log(cases);
const prefs={motion:true,spells:true,sound:false,voice:false,speed:1};
for(const n of [1,2,3]){
const [i,step,w,key]=cases[n],s=games[i];Object.assign(s,{battleVersion:1,presentationStep:step,presentationPaused:true});
await size(960,540,packed?2:1);await patch({prefs,active:s,history:[]});await click('resume');await wait(n===3?795:650);
assert.equal(await ev("document.querySelectorAll('.losing').length"),n);
assert.equal(await ev("document.querySelectorAll('.battle-stage').length"),1);
assert(await ev("document.querySelector('.winning').classList.contains('seat-"+w+"')"));
await shot('diagnostics/card-parlor/battle-'+n+'.png');
if(n===3){assert.equal((await state()).active.presentationPaused,true);await click('pause-reveal');
  const scores=()=>ev("Array.from(document.querySelectorAll('.live-scores b'),el=>Number(el.textContent))");
  assert.deepEqual(await scores(),[0,0,0,0]);
  await wait(130);await click('pause-reveal');
  const frozen=(await state()).active.presentationFraction;
  assert(frozen>0&&frozen<.5);
  await wait(740);assert.deepEqual(await scores(),[0,0,0,0]);
  assert(!await ev("!!document.querySelector('.in-combat.contact')"));
  await click('pause-reveal');await wait(760);
  assert.deepEqual(await scores(),[45,-32,-5,-8]);
  await click('pause-reveal');await click('pause-reveal');
  assert.deepEqual(await scores(),[45,-32,-5,-8]);
  await click('pause-reveal');await click('skip-reveal');assert.deepEqual((await state()).active.scores,s.scores);}
}
assert.deepEqual(errors,[]);
}finally{close();}
