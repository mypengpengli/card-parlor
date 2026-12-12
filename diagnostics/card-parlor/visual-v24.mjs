import {ev,patch,send,size,wait,close,errors,state,shot,click} from './browser.mjs';
import E from '../../card-parlor/engine.js';
import assert from 'node:assert/strict';
const prefs={sound:false,voice:false,motion:true,spells:true,speed:1};
const url=process.env.PARLOR_TEST_URL||'http://127.0.0.1:8793/';
const snap=name=>shot('diagnostics/card-parlor/'+name+'.png');
try{
 await size(960,540);await send('Page.navigate',{url});await wait(480);
 await patch({prefs,history:[]});await click('intro-realm');await snap('intro24');await click('close');
 await patch({prefs,active:E.newRealm(745),history:[]});await click('resume');await wait(420);await snap('first24');
 await click('put');await wait(270);await snap('hint24');await click('put');await wait(450);
 await click('auto-arrange');await wait(730);
 for(const [w,h] of [[320,640],[390,844],[1024,768],[960,540]]){
   await size(w,h);await wait(110);
   const issue=await ev(`(()=>{
    const rect=s=>document.querySelector(s).getBoundingClientRect();
    const overlaps=(s,t)=>{const a=rect(s),b=rect(t);return a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom};
    return overlaps('.realm-board','.actionbar')||overlaps('.hand','.actionbar')||overlaps('.realm-op','.realm-board')||document.body.textContent.includes('??')})()`);
   assert.equal(issue,false,'overlap '+w+'x'+h);
 }
 const games=[];
 for(let seed=1;seed<=12;seed++){
   const s=E.newRealm(seed);for(let k=0;k<2;k++){for(let p=0;p<4;p++)E.autoArrange(s,p,seed>8?0:1);E.reveal(s);if(!k){E.ascend(s);E.discardRealm(s,[[],[],[],[]]);}}
   games.push(s);
 }
 // Manual non-optimised hands exercise the basic strike, which auto-arrange
 // usually filters out. No score, card or result overrides.
 const low=E.newRealm(5684);
 for(let i=0;i<4;i++){E.put(low,i,low.hands[i].slice(0,2),0);E.put(low,i,low.hands[i].slice(0,3),1);}
 E.reveal(low);
 games.push(low);
 const cases=await ev('('+function(games){
  const cases={};
  games.forEach((s,i)=>{const r=s.results.at(-1);for(let z=0;z<r.values[0].length;z++){
    const actions=ParlorBattle.plan(r,z,true);actions.forEach((a,k)=>{
      const key=a.info?.key||'single';
      if((a.winner===0||key==='single')&&a.targets.length&&(!cases[key]||cases[key].world<z))
        cases[key]={seed:i,step:z*9+2+k,world:z,contact:ParlorBattle.impact(a)};
    });
  }});return cases;
 }.toString()+')('+JSON.stringify(games)+')');
 assert(cases.single);
 for(const key of ['single','pair','straight','straight-flush']){
   const c=cases[key];if(!c)continue;
   const active={...games[c.seed],battleVersion:1,presentationStep:c.step,presentationPaused:true,presentationFraction:c.contact*(key==='pair'?.82:1)};
   await patch({prefs,active,history:[]});await click('resume');await wait(230);await snap(key+'24');
   assert(await ev('!!document.querySelector(".in-combat canvas")'));
   assert.equal(await ev('!!document.querySelector(".contact")'),key!=='pair');
 }
 console.log('PASS staged art, previews, safety, cast, contact',Object.keys(cases));
 assert.deepEqual(errors,[]);
}finally{close()}
