import assert from 'node:assert/strict';
import {size,shot,ev,click,patch,state,until,wait,close,errors,reload,send} from './browser.mjs';
const prefs={sound:false,motion:false,speed:2,difficulty:1};
try{
  await send('Page.navigate',{url:process.env.PARLOR_TEST_URL||'http://127.0.0.1:8793/'});await wait(400);
  await size(960,540);await patch({prefs,history:[{mode:'dd'}],active:{mode:'dd',hands:[]}});
  assert(!await ev("!document.querySelector('footer [data-action=intro-dd]')||!!document.querySelector('[data-action=resume]')"));
  await click('fx-preview');for(let z=0;z<3;z++){
    await ev("document.querySelectorAll('.schools button')["+z+"].click()");
    for(let i=0;i<9;i++)await ev("document.querySelectorAll('.spell-list button')["+i+"].click()");
  }
  await click('close');await click('intro-realm');await click('start');
  // Actual pointer taps choose cards. Reset returns player-placed cards.
  const before=(await state()).active.hands[0].length;
  const pt=await ev(`(()=>{const r=document.querySelector('.hand [data-card]').getBoundingClientRect();return {x:r.left+8,y:r.top+12};})()`);
  await send('Input.dispatchMouseEvent',{type:'mousePressed',x:pt.x,y:pt.y,button:'left',clickCount:1});await send('Input.dispatchMouseEvent',{type:'mouseReleased',x:pt.x,y:pt.y,button:'left',clickCount:1});
  assert.equal(await ev(`document.querySelectorAll('.hand .selected').length`),1,'pointer selection');
  await ev(`document.querySelector('.zone[data-zone="0"]').click()`);await wait(80);
  assert.equal((await state()).active.hands[0].length,before-1);await click('reset-board');assert.equal((await state()).active.hands[0].length,before);
  await ev(`document.querySelector('.zone[data-zone="0"]').click()`);await wait(50);
  assert.equal((await state()).active.hands[0].length,before,'first empty-zone tap only suggests');assert.equal(await ev(`document.querySelectorAll('.hand .selected').length`),2);assert(await ev(`document.querySelector('.zone[data-zone="0"]').classList.contains('suggesting')`));
  await ev(`document.querySelector('.zone[data-zone="0"]').click()`);await wait(80);assert.equal((await state()).active.hands[0].length,before-2);await click('reset-board');
  for(let r=1;r<=4;r++){
    await click('auto-arrange');await until(async()=>await ev(`!!document.querySelector('[data-action="commit"]:not(:disabled)')`));
    assert.equal((await state()).active.round,r);
    if(r===1)await shot('diagnostics/card-parlor/realm.png');
    if(r===2)await shot('diagnostics/card-parlor/realm-r2.png');
    await click('commit');await until(async()=>(await state()).active.phase==='result');
    if(await ev(`!!document.querySelector('[data-action="skip-reveal"]')`))await click('skip-reveal');
    if(r===2){await shot('diagnostics/card-parlor/realm-result.png');await click('settlement-detail');await click('close');}
    await click('next-round');
    if(r<4){const next=(await state()).active;if(next.phase==='discard')await click('discard');else{assert(next.resets[0]);assert.equal(next.phase,'arrange');assert.equal(next.hands[0].length,13);}}
  }
  assert.equal((await state()).history.length,1);assert.equal((await state()).active.phase,'over');
  await shot('diagnostics/card-parlor/realm-final.png');await click('finish-home');
  await click('records');assert(await ev(`document.querySelectorAll('.record').length===1`));await click('rules');assert(await ev(`document.body.textContent.includes('独立积分表')`));await click('lobby');
  for(const [w,h]of [[320,640],[390,844],[430,932],[540,960]]){await size(w,h);assert.equal(await ev('document.body.scrollWidth'),w,`horizontal overflow ${w}`);await shot(`diagnostics/card-parlor/home-${w}.png`);}
  assert.deepEqual(errors,[]);console.log('PASS realm, codex, four widths.');
}finally{close();}
