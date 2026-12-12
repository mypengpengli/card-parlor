import assert from 'node:assert/strict';
import E from '../../card-parlor/engine.js';
import study from '../../card-parlor/study.js';
const S=study.ParlorStudy;
import {ev,wait,send,state,click,errors,patch,size,shot,close,until} from './browser.mjs';
function play(seed){
  const s=E.newRealm(seed);
  for(let r=1;r<=4;r++){
    for(let p=0;p<4;p++)E.autoArrange(s,p);
    E.reveal(s);
    const current=s.results.at(-1);
    current.reserve=s.hands[0].slice();current.lockedCards=s.locked[0].flat();
    if(r<4){E.ascend(s);E.discardRealm(s,[[],[],[],[]]);}
  }
  Object.assign(s,{battleVersion:1,presentationStep:28,presentationPaused:false});
  return s;
}
try{
  let improved=0,sample;
  for(let seed=1;seed<=24;seed++){
    const s=play(seed),raw=JSON.stringify(s);
    for(const snap of S.snapshot(s)){
      const lab=S.create(E,snap);
      lab.suggest();const result=lab.view();
      assert.equal(result.base.total,snap.score);
      assert(result.trial.total>=result.base.total);
      if(result.trial.total>snap.score){
        improved++;
        if(!sample&&snap.round===4&&snap.locked.length)sample=s;
      }
      assert.equal(result.trial.total,result.trial.net.reduce((v,n)=>v+n,0)+result.trial.bonus);
      for(const id of snap.locked)assert.equal(result.rows.findIndex(row=>row.includes(id)),snap.boards[0].findIndex(row=>row.includes(id)));
      lab.reset();assert.equal(lab.view().trial.total,snap.score);
    }
    assert.equal(JSON.stringify(s),raw);
  }
  assert(sample);console.log('24 full deals / 96 trial rounds, beneficial single swaps:',improved);
  const settings={motion:false,spells:true,myFights:true,voice:false,sound:false,speed:2};
  await send('Page.navigate',{url:process.env.PARLOR_TEST_URL||'http://127.0.0.1:8793/'});await wait(400);await size(960,540);
  const game=E.newRealm(399);
  await patch({prefs:settings,active:game,history:[]});await click('resume');await click('put');
  assert.equal(await ev("document.querySelectorAll('.preview-card').length"),2);
  await click('put');await click('auto-arrange');await wait(200);await click('reset-board');
  await click('undo-board');assert(E.realmReady((await state()).active,0));
  await click('undo-board');assert.equal((await state()).active.boards[0][0].length,2);
  await click('undo-board');assert.deepEqual((await state()).active.hands[0],game.hands[0]);
  await click('auto-arrange');await wait(200);await click('commit');
  assert.equal((await state()).active.undo,undefined);
  await ev("window.watched=[];const fn=ParlorBattle.mount;ParlorBattle.mount=(host,a,...rest)=>{watched.push(a.net[0]);return fn(host,a,...rest)}");
  await until(()=>ev("!!document.querySelector('.result-ready')"));
  const watch=await ev('watched');assert(watch.length>0&&watch.every(v=>v!==null));
  assert.deepEqual(await ev("Array.from(document.querySelectorAll('.live-scores b'),n=>Number(n.textContent.replaceAll(',','')))"),(await state()).active.results[0].delta);
  await patch({prefs:settings,active:sample,history:[]});await click('resume');
  await shot('diagnostics/card-parlor/score23.png');const before=await state();await click('study-now');
  assert.equal(await ev("document.querySelectorAll('.study button:disabled').length"),5);
  await ev("document.querySelector('[data-row=\"0\"]:enabled').click();document.querySelector('[data-row=\"3\"]:enabled').click()");
  assert.equal(await ev("document.querySelectorAll('.study .exchanged').length"),2);
  await click('study-reset');await click('study-suggest');await shot('diagnostics/card-parlor/study23.png');
  assert.equal(await ev("document.querySelectorAll('.study .exchanged').length"),2);assert.deepEqual(await state(),before);
  await click('close');await click('next-round');await click('final-review');await click('study-round');await click('close');
  await click('finish-home');await click('records');await click('study-history');await click('study-suggest');
  await click('close');assert.equal((await state()).history.length,1);assert.equal((await state()).history[0].score,sample.scores[0]);
  assert.deepEqual(errors,[]);console.log('PASS preview, undo stack, focus playback, score identity, historical review, locked cards, isolation');
}finally{close()}
