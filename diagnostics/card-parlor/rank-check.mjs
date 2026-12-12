import {send,ev,wait,patch,click,size,state,shot,close,errors,until} from './browser.mjs';
import E from '../../card-parlor/engine.js';
import assert from 'node:assert/strict';
const url=process.env.PARLOR_TEST_URL||'http://127.0.0.1:8793/';
const source=`window.calls=[];window.n=0;window.xhs={launchOptions:{miniToolEnv:{buildVersion:9533000}},miniTool:{
rewardAuthor:async()=>({errMsg:'rewardAuthor:ok'}),followAuthor:async()=>({follow_status:1}),
getRankList:async p=>{calls.push(['list',p]);if(window.deny)throw {errCode:1005};if(!n++)throw {errCode:2002};
return {data:p.period==='month'?[]:Array.from({length:100},(_,i)=>({rank:i+1,score:891.2-i*10,nickname:['云游小仙','茶山客','山海之间','风吹麦浪',null,'<img src=x>'][i%6]}))}},
getMyRank:async p=>{calls.push(['me',p]);return p.period==='week'?{status:'EXACT',rank:11,score:791.2}:{status:p.period==='day'?'OVER_LIMIT':'NO_SCORE'}},
submitScore:async p=>{calls.push(['send',p]);if(p.board===2&&!window.failed){window.failed=true;throw {errCode:2009}}return {score:p.score}}
}};`;
const has=sel=>ev('!!document.querySelector('+JSON.stringify(sel)+')');
const tab=async val=>{await ev('document.querySelector(\'[data-action="rank-period"][data-value="'+val+'"]\').click()');await wait(120)};
try{
 await size(960,540);
 const hook=await send('Page.addScriptToEvaluateOnNewDocument',{source});
 try{
 await send('Page.navigate',{url});await wait(460);
 await click('ranks');assert(!await has('.rank-scroll'));await until(()=>has('.rank-scroll'));
 assert.equal(await ev('document.querySelectorAll(".ladder-row").length'),100);
 assert(!await has('.ladder-row img'));assert.equal(await ev('calls.length'),3);
 await shot('diagnostics/card-parlor/ladder.png');
 await click('close');await click('ranks');assert.equal(await ev('calls.length'),3);
 await tab('day');assert(await ev("document.querySelector('.ladder').textContent.includes('500')"));
 await tab('month');assert(await ev("document.querySelector('.ladder').textContent.includes('本期还没有')"));
 await ev("document.querySelector('[data-action=rank-board][data-value=\"2\"]').click()");await wait(90);
 assert.equal(await ev('calls.at(-1)[1].board'),2);
 const s=E.newRealm(111);
 for(let r=1;r<=4;r++){for(let p=0;p<4;p++)E.autoArrange(s,p);E.reveal(s);if(r<4){E.ascend(s);E.discardRealm(s,[[],[],[],[]]);}}
 Object.assign(s,{presentationStep:28,battleVersion:1});
 await patch({active:s,prefs:{sound:false,voice:false,motion:true},history:[7,-19,29,82].map(score=>({mode:'realm',score}))});
 await click('resume');await click('next-round');assert.deepEqual(await ev('calls'),[]);
 assert(await has('.medals [data-action="reward-author"]'));
 await shot('diagnostics/card-parlor/publish.png');
 await click('publish-score');await click('publish-score');
 assert.deepEqual(await ev('calls'),[['send',{board:1,score:s.scores[0]}],['send',{board:2,score:(s.scores[0]+99)/5}],['send',{board:2,score:(s.scores[0]+99)/5}]]);
 await ev("document.querySelector('.publish-rank [data-action=ranks]').click()");await wait(750);await click('close');
 assert(await has('.publish-rank button:disabled'));assert.equal((await state()).history.length,5);
 await click('finish-home');await ev("window.deny=true");await click('ranks');await tab('all');
 assert(!await has('[data-rank-entry]'));
 }finally{await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:hook.identifier});}
 assert.deepEqual(errors,[]);console.log('PASS ranking mock, cache, retry, escaped names, partial submission, five-game average, denied fallback');
}finally{close()}
