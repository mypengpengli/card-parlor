import {send,ev,wait,patch,click,size,shot,close,errors} from './browser.mjs';
import assert from 'node:assert/strict';
const url=process.env.PARLOR_TEST_URL||'http://127.0.0.1:8793/';
const {identifier}=await send('Page.addScriptToEvaluateOnNewDocument',{source:`window.xhs={launchOptions:{miniToolEnv:{buildVersion:9533000}},miniTool:{submitScore(){},getRankList(){},getMyRank(){},rewardAuthor(){}}}`});
try{
 await send('Page.navigate',{url});await wait(400);
 await size(960,540);await patch({history:[],active:null,prefs:{voice:true,sound:true}});
 await shot('diagnostics/card-parlor/duo-home.png');
 const dd=await ev(`(()=>{const e=Parlor,s=e.newDD(99);while(s.phase==='bid')e.bid(s,s.turn,s.turn===0);e.doubleDD(s,false,1);return s})()`);
 assert.equal(dd.hands[0].length,20);
 await patch({history:[],dd,active:null,prefs:{voice:true,sound:true}});
 await click('intro-dd');await click('resume-dd');
 await ev("ParlorVoice.say('m_single_big_joker',0,'你')");
 await wait(300);await shot('diagnostics/card-parlor/duo-dd.png');
 const check=()=>ev(`(()=>{
 const intersects=(a,b)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;
 const rect=el=>el.getBoundingClientRect();
 const get=s=>[...document.querySelectorAll(s)].map(rect);
 return get('.hand .playing-card').filter(c=>get('.hand-heading button,.hand-heading strong').some(b=>intersects(c,b))).length+
 get('#voice-caption').filter(c=>get('.actionbar button').some(b=>intersects(c,b))).length;
 })()`);
 for(const [w,h] of [[960,540],[559,1180],[390,844],[1024,768],[844,390]]){
   await size(w,h);await wait(100);assert.equal(await check(),0,'overlap '+w);
 }
 await click('leave');await click('pause-home');
 assert.equal(await ev("Object.keys(ParlorVoiceData.lines).length"),122);
 assert.deepEqual(errors,[]);console.log('PASS both entries, full landlord hand in five sizes and 122 voice lines');
}finally{await send('Page.removeScriptToEvaluateOnNewDocument',{identifier});close()}
