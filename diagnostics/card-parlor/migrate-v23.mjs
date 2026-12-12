import {send,ev,wait,click,shot,size,errors,close,until,reload} from './browser.mjs';
import E from '../../card-parlor/engine.js';
import assert from 'node:assert/strict';
const url=process.env.PARLOR_TEST_URL||'http://127.0.0.1:8793/';
const oldGame=E.newRealm(338);
const saved={v:1,prefs:{motion:false,voice:false,sound:false},active:oldGame,history:[{mode:'realm',score:92}],ddHistory:[{mode:'dd',score:20}]};
const prior='card-parlor-save-v1';
const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:`
window.bridgeCalls=[];
window.xhs={miniTool:{
 getLaunchOptions:async()=>({miniToolEnv:{buildVersion:9533000}}),
 getStorage:async({key})=>{bridgeCalls.push('read');return {data:sessionStorage.getItem('test:'+key)||''}},
 setStorage:async({key,data})=>{bridgeCalls.push('write');sessionStorage.setItem('test:'+key,data);return {errMsg:'setStorage:ok'}}
}};
`});
try{
 // Seed after the previous document's pagehide flush, before this app boots.
 const seed=await send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('${prior}',${JSON.stringify(JSON.stringify(saved))});sessionStorage.removeItem('test:${prior}');`});
 await size(960,540);await send('Page.navigate',{url});await wait(400);
 await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:seed.identifier});
 await until(()=>ev("!!document.querySelector('[data-action=resume]')"));
 assert.deepEqual(await ev('bridgeCalls'),['read','write','read']);
 assert.equal(await ev("localStorage.getItem('"+prior+"')"),null);
 await click('resume');await click('put');await click('put');await click('leave');await click('pause-home');
 await reload();await click('resume');await wait(50);
 const restored=await ev("JSON.parse(sessionStorage.getItem('test:"+prior+"'))");
 assert.equal(restored.history.length,1);assert.equal(restored.ddHistory.length,1);assert.equal(restored.active.boards[0][0].length,2);
 assert.equal(await ev("document.querySelectorAll('.zone[data-zone=\"0\"] .playing-card').length"),2);
 await click('undo-board');assert.deepEqual(await ev("JSON.parse(sessionStorage.getItem('test:"+prior+"')).active.hands[0]"),oldGame.hands[0]);
 assert.deepEqual(errors,[]);console.log('PASS actual boot, async launch, read-back migration, board restore and undo');
}finally{await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});close()}
