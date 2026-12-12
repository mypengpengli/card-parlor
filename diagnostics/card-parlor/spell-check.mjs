import assert from 'node:assert/strict';
import E from '../../card-parlor/engine.js';
import {send,ev,wait,patch,click,size,state,shot,close,errors} from './browser.mjs';
const prefs={sound:false,voice:false,motion:true,haptics:false,speed:1};
function result(){const s=E.newRealm(51);for(let round=1;round<=2;round++){for(let p=0;p<4;p++)E.autoArrange(s,p);E.reveal(s);if(round<2){E.ascend(s);E.discardRealm(s,[[],[],[],[]]);}}s.presentationStep=2;s.presentationPaused=true;return s;}
try{
 await send('Page.navigate',{url:process.env.PARLOR_TEST_URL||'http://127.0.0.1:8793/'});await wait(300);await size(960,540);
 const labels=['对子','两对','三条','顺子','同花','葫芦','四条','同花顺'],keys=['pair','two-pairs','triple','straight','flush','fullhouse','four','straight-flush'];
 // Fixed result fixtures isolate presentation mapping without altering rules or scoring.
 for(let i=0;i<labels.length;i++){
  const s=result(),r=s.results[1];r.pairs[0].diffs[0]=i%2?10:-10;const winner=i%2?0:1;r.values[winner][0].label=labels[i];
  await patch({prefs,active:s,history:[]});await click('resume');await wait(100);
  assert.equal(await ev(`document.querySelector('.spell-active').dataset.spell`),keys[i]);assert((await ev(`document.querySelector('.spell-emblem').textContent`)).startsWith(winner===0?'你':'阿岚'));
  assert.equal(await ev(`document.querySelectorAll('#clash-vfx canvas').length`),1);
  assert(await ev(`(()=>{const c=document.querySelector('#clash-vfx canvas'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;return d.some((v,i)=>i%4===3&&v>0);})()`));
  assert.deepEqual((await state()).active.scores,s.scores);if(i===7)await shot('diagnostics/card-parlor/spell-dragon-seat-proof.png');
 }
 // The same legal pair has distinct names and geometry in each realm; no score changes.
 const realmNames=[],realmArt=[];for(let z=0;z<3;z++){const s=result(),r=s.results[1];s.presentationStep=z*9+2;r.pairs[0].diffs[z]=10;r.values[0][z].label='对子';await patch({prefs,active:s,history:[]});await click('resume');await wait(80);assert.equal(await ev(`document.querySelector('#clash-vfx').dataset.realm`),String(z));assert(await ev(`!!document.querySelector('.spell-chrome.realm-${z}')`));realmArt.push(await ev("getComputedStyle(document.querySelector('.realm-sky')).backgroundPosition"));realmNames.push(await ev(`document.querySelector('.spell-emblem').textContent`));await shot('diagnostics/card-parlor/spell-realm-'+z+'.png');}assert.equal(new Set(realmNames).size,3);assert.equal(new Set(realmArt).size,3);
 const sky=[];for(let round=1;round<=4;round++){const s=result();s.round=round;await patch({prefs,active:s,history:[]});await click('resume');sky.push(await ev(`getComputedStyle(document.querySelector('.realm-sky')).backgroundImage`));}assert.equal(new Set(sky).size,4);
 const pulse=result();pulse.presentationStep=20;pulse.presentationPaused=false;pulse.results[1].pairs[0].diffs[2]=10;pulse.results[1].values[0][2].label='四条';await patch({prefs,active:pulse,history:[]});await click('resume');await wait(60);assert.equal(await ev(`document.querySelectorAll('.spell-atmosphere').length`),1);assert.equal(await ev(`document.querySelector('.spell-atmosphere').style.getPropertyValue('--origin-x')`),'50%');await click('pause-reveal');assert.equal(await ev(`document.querySelectorAll('.spell-atmosphere').length`),0);
 // A redraw of the same event holds a frame instead of starting a new animation.
 await click('pause-reveal');await wait(120);assert.equal(await ev(`document.querySelectorAll('#clash-vfx canvas').length`),1);await click('skip-reveal');assert.equal(await ev(`document.querySelectorAll('#clash-vfx canvas').length`),0);
 const s=result();await patch({prefs:{...prefs,motion:false},active:s,history:[]});await click('resume');assert.equal(await ev(`document.querySelectorAll('#clash-vfx canvas').length`),0);
 await patch({prefs:{...prefs,spells:false},active:s,history:[]});await click('resume');assert.equal(await ev(`document.querySelectorAll('#clash-vfx canvas').length`),0);await click('settings');assert.equal(await ev(`document.querySelector('[data-action="spells"]').textContent`),'关');await click('spells');assert.equal(await ev(`document.querySelector('[data-action="spells"]').textContent`),'开');await click('close');
 // System reduced-motion overrides a previously saved motion=true preference.
 await send('Emulation.setEmulatedMedia',{features:[{name:'prefers-reduced-motion',value:'reduce'}]});await patch({prefs,active:s,history:[]});await click('resume');assert.equal(await ev(`document.querySelectorAll('#clash-vfx canvas').length`),0);await send('Emulation.setEmulatedMedia',{features:[]});
 assert.deepEqual(errors,[]);console.log('PASS eight type mappings, actual winner label, real atlas pixels, pause/skip cleanup, motion-off/system-reduced-motion, unchanged scores.');
}finally{close();}
