import {send,ev,click,wait,errors,close,size,shot} from './browser.mjs';
import assert from 'node:assert/strict';
const button='[data-action="reward-author"]';
const visible=()=>ev("!!document.querySelector('"+button+"')");
try{
 await size(960,540);
 for(const [os,v,method,asyncLaunch] of [['iOS',9532999,true,false],['Android',9532999,true,true],['iOS',9533000,false,false],['iOS',9533000,true,true],['Android',9534000,true,false]]){
  const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    window.calls=[];const launch={miniToolEnv:{buildVersion:${v},platform:'${os}'}};
    window.xhs={launchOptions:${asyncLaunch?'{}':'launch'},miniTool:{getLaunchOptions:async()=>launch,
      rewardAuthor:${method?'(...args)=>new Promise((resolve,reject)=>{calls.push(args);window.complete=resolve;window.cancel=reject;})':'undefined'}}};
  `});
  await send('Page.navigate',{url:process.env.PARLOR_TEST_URL||'http://127.0.0.1:8793/'});await wait(450);
  await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});
  const supported=v>=9533000&&method;
  assert.equal(await visible(),false,'lobby must never show reward');
  assert(!await ev("document.querySelector('.shrine').innerText.includes('赞赏')"));
  await click('settings');
  assert.equal(await visible(),supported);assert.equal(await ev('calls.length'),0);
  if(!supported)continue;
  await shot('diagnostics/card-parlor/shrine-reward.png');
  await click('reward-author');await ev("document.querySelector('"+button+"').click()");
  assert.deepEqual(await ev('calls'),[[]]);
  await ev("complete({errMsg:'rewardAuthor:ok'})");await wait(30);
  await ev("document.querySelector('#overlay "+button+"').click()");
  await ev("cancel({errCode:20002})");await wait(40);await click('close');
  assert.equal(await ev("calls.length"),2);
  assert.equal(await visible(),false);
  await click('settings');await click('reward-author');await ev("cancel({errCode:500})");await wait(40);
  assert(await ev("document.querySelector('#toast').textContent.includes('暂时')"));
  await click('close');assert.equal(await visible(),false);
  await click('intro-realm');assert.equal(await visible(),false);await click('close');
 }
 assert.deepEqual(errors,[]);console.log('PASS no home reward, settings reward availability, async version, manual tap only, no args, duplicate, cancel and reject');
}finally{close()}
