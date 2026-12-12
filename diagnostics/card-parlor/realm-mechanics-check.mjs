import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {ev,patch,send,size,wait,close,errors,state,shot} from './browser.mjs';

const require=createRequire(import.meta.url),E=require('../../card-parlor/engine.js');
const prefs={sound:false,voice:false,motion:false,speed:2,difficulty:1};

async function load(active){await patch({v:1,prefs,history:[],active,sessionDifficulty:1});await ev(`document.querySelector('[data-action="resume"]').click()`);await wait(70);}
function roundResult(round){const s=E.newRealm(9137);for(let r=1;r<=round;r++){for(let p=0;p<4;p++)E.autoArrange(s,p,1);E.reveal(s);if(r<round){E.ascend(s);E.discardRealm(s,[[],[],[],[]]);}}return s;}
const invariant=s=>s.hands.flat().concat(s.boards.flat(2),s.stock);

try{
  await size(960,540);await send('Page.navigate',{url:process.env.PARLOR_TEST_URL||'http://127.0.0.1:8793/'});await wait(900);

  let s=E.newRealm(4112),before=s.hands[0].slice();await load(s);
  await ev(`document.querySelector('.zone[data-zone="0"] .slot').click()`);await wait(40);
  let live=(await state()).active;
  assert.deepEqual(live.hands[0],before,'first plus tap does not place cards');
  assert.equal(await ev(`document.querySelectorAll('.hand .selected').length`),2);
  assert(await ev(`document.querySelector('.zone[data-zone="0"]').classList.contains('suggesting')`));
  await shot('diagnostics/card-parlor/realm-slot-suggestion.png');
  const suggested=await ev(`Array.from(document.querySelectorAll('.hand .selected')).map(x=>Number(x.dataset.card))`),shown=E.realmEval(suggested,0);
  for(let i=0;i<before.length;i++)for(let j=i+1;j<before.length;j++)assert(E.compareRealm(shown,E.realmEval([before[i],before[j]],0))>=0,'slot suggestion must be strongest for that realm');
  await ev(`document.querySelector('.zone[data-zone="0"] .slot').click()`);await wait(50);live=(await state()).active;assert.equal(live.boards[0][0].length,2);assert.equal(live.hands[0].length,6);

  s=E.newRealm(4112);await load(s);await ev(`document.querySelector('.zone[data-zone="0"] .slot').click()`);await ev(`document.querySelector('.zone[data-zone="1"] .slot').click()`);await wait(40);live=(await state()).active;
  assert.equal(live.boards[0][0].length,0);assert.equal(live.boards[0][1].length,0);assert.equal(await ev(`document.querySelectorAll('.hand .selected').length`),3);assert(await ev(`document.querySelector('.zone[data-zone="1"]').classList.contains('suggesting')`));

  s=roundResult(1);assert(s.resets.every(x=>x===null));await load(s);await ev(`document.querySelector('[data-action="next-round"]').click()`);await wait(60);live=(await state()).active;
  assert.equal(live.phase,'discard');assert.equal(live.hands[0].length,3);assert.equal(live.boards[0].flat().length,5);assert.equal(await ev(`document.querySelectorAll('[data-action="discard"]').length`),1);
  await ev(`document.querySelector('[data-action="discard"]').click()`);await wait(60);live=(await state()).active;assert.equal(live.phase,'arrange');assert.deepEqual(live.hands.map(x=>x.length),[8,8,8,8]);assert.equal(new Set(invariant(live)).size,52);

  s=roundResult(2);s.resets=['得证大道',null,'隐忍渡劫',null];await load(s);await ev(`document.querySelector('[data-action="next-round"]').click()`);await wait(80);live=(await state()).active;
  assert.equal(live.phase,'arrange');assert.deepEqual(live.hands.map(x=>x.length),[13,8,13,8]);assert.deepEqual(live.boards.map(b=>b.flat().length),[0,5,0,5]);assert.equal(await ev(`document.querySelectorAll('[data-action="discard"]').length`),0);assert((await ev(`document.querySelector('.realm-instruction').textContent`)).includes('跳过弃补'));assert.equal(new Set(invariant(live)).size,52);

  s=roundResult(2);s.resets=['得证大道',null,'隐忍渡劫',null];E.ascend(s);s.stock.push(...s.hands[0].splice(0,3));for(const p of [1,3])while(s.hands[p].length<8)s.hands[p].push(s.stock.pop());s.phase='arrange';assert.equal(s.hands[0].length,10);await load(s);live=(await state()).active;
  assert.equal(live.hands[0].length+live.boards[0].flat().length,13);assert.equal(new Set(invariant(live)).size,52);

  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({pass:true,slotSuggestsExactZone:true,switchingSlotRecommendsAgain:true,normalDiscardRefillsEight:true,resetsSkipDiscardAndKeepThirteen:true,oldResetSaveRestored:true},null,2));
}finally{close();}
