'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const load=(file,c)=>vm.runInNewContext(fs.readFileSync(__dirname+'/../src/'+file+'.js','utf8'),c);
function env(tap={},overrides={}){
  const c={setTimeout,clearTimeout,window:{tap},document:{hidden:false},navigator:{}};
  load('tap-config',c);
  c.window.DouxianConfig={...c.window.DouxianConfig,...overrides};
  load('platform',c);load('rank',c);
  return c;
}
function adEnv(mode){
  const ads=[];
  const ctx=env({createRewardedVideoAd(opts){
    assert.deepEqual({...opts},{orientation:'landscape'});
    const a={onClose(fn){this.close=fn},onError(fn){this.error=fn},onLoad(fn){this.loaded=fn},
      load(){return mode==='load'?Promise.reject(Error()):Promise.resolve()},
      show(){if(mode==='show')throw Error();return Promise.resolve()}};
    ads.push(a);return a;
  }},{ads:true});
  return {api:ctx.window.ParlorPlatform,ads};
}
test('unconfigured client never creates or sends ads, scores, shares or events',async()=>{
  const trap=()=>assert.fail('called a disabled API');
  const c=env({createRewardedVideoAd:trap,getTapDBDataAnalysisManager:trap,getLeaderboardManager:trap,showShareboard:trap},{ads:false,analytics:false,boards:{},shareTemplate:''});
  const p=c.window.ParlorPlatform;
  assert.equal(p.canShare(),false);assert.equal(await p.prepareAd(),false);
  assert.equal(c.window.ParlorRank.enabled(),false);await p.track('match_start',{},true);
});
test('no reward from a close before show or an early close',async()=>{
  const {api,ads}=adEnv();
  assert.equal(await api.prepareAd(),true);
  const ad=ads[0];ad.close({isEnded:true});
  const answer=api.showAd();assert.equal(await api.showAd(),'failed');
  ad.close({isEnded:false});ad.close({isEnded:true});
  assert.equal(await answer,'early');
  await api.prepareAd();const pending=api.showAd();ad.close({isEnded:true});
  ads[1].close({isEnded:1});assert.equal(await pending,'early');
});
test('only an explicit full close succeeds, once',async()=>{
  const {api,ads}=adEnv();
  await api.prepareAd();await api.prepareAd();assert.equal(ads.length,1);
  const response=api.showAd();ads[0].close({isEnded:true});ads[0].error();
  assert.equal(await response,'complete');assert.equal(await api.showAd(),'failed');
});
test('ad failures clear pending state and allow returning to the game',async()=>{
  assert.equal(await adEnv('load').api.prepareAd(),false);
  const {api}=adEnv('show');await api.prepareAd();assert.equal(await api.showAd(),'failed');
  const other=adEnv();await other.api.prepareAd();const result=other.api.showAd();
  other.ads[0].error();other.ads[0].close({isEnded:true});assert.equal(await result,'failed');
});
test('history uses rolling averages, public submission is integer, guarded and once',async()=>{
  let submits=0;
  const {ParlorRank:r}=env({getLeaderboardManager(){return {
    submitScores({scores,callback}){
      submits++;assert.equal(scores[0].score,5);assert.equal(scores[1].score,2);
      callback.onSuccess({results:scores.map(x=>({leaderboardId:x.leaderboardId,scoreResult:{rawScore:x.score}}))});
    }}}},{boards:{single:'s',average:'a'}}).window;
  const history=[5,3,7,-2,-5,9].map((score,id)=>({score,id}));
  assert.equal(r.windows(history,'average')[0].score,1.6);
  assert.equal(r.windows(history,'average')[1].score,2.4);
  assert.equal(r.windows(history.slice(0,4),'average').length,0);
  const game={phase:'result',seed:0,results:[1,2,3,4],recorded:true};
  await r.submit(game,history);assert.equal(submits,0);
  game.phase='over';await Promise.all([r.submit(game,history),r.submit(game,history)]);
  await r.submit(game,history);assert.equal(submits,1);
});
test('incomplete board response permits retry',async()=>{
  const r=env({getLeaderboardManager:()=>({submitScores:o=>o.callback.onSuccess({results:[]})})},{boards:{single:'a'}}).window.ParlorRank;
  const game={phase:'over',seed:0,results:[1,2,3,4],recorded:true};
  await assert.rejects(r.submit(game,[{id:0,score:-20}]));assert.ok(!game.sending&&!game.sent);
});
test('same deck counts as separate matches in both boards, submit only the newest result once',async()=>{
  const calls=[];
  const r=env({getLeaderboardManager:()=>({submitScores:({scores,callback})=>{
    calls.push(scores.map(x=>x.score).join(','));
    callback.onSuccess({results:scores.map(s=>({leaderboardId:s.leaderboardId,scoreResult:{rawScore:s.score}}))});
  }})},{boards:{single:'s',average:'a'}}).window.ParlorRank;
  const history=[-10,31,16,16,-24,7].map((score,i)=>({id:100-i,score,seed:i<2?42:i}));
  history[0].rematchOf=99;
  const replay={phase:'over',seed:42,id:100,rematchOf:99,results:[1,2,3,4],recorded:true};
  assert.equal(r.windows(history,'single').length,6);
  assert.equal(r.windows(history,'average')[0].score,5.8);
  await r.submit({...replay,id:99},history);
  await Promise.all([r.submit(replay,history),r.submit(replay,history)]);
  assert.deepEqual(calls,['-10,6']);
});
test('old saves are compatible and invalid or duplicate tickets are ignored',()=>{
  const c=env(),save={v:1,history:[]};
  c.localStorage={getItem:()=>JSON.stringify(save)};
  load('save',c);
  assert.equal(c.window.ParlorSave.load().tickets.length,0);
  const t={source:1,seed:0,difficulty:0,score:-38,time:Date.now()};
  save.tickets=[t,t,null,{...t,source:2,seed:-1},{...t,source:'invalid'}];
  assert.equal(c.window.ParlorSave.load().tickets.length,1);
});
test('bad save is never overwritten and blocked storage remains playable',()=>{
  const c=env();let raw='{';
  c.localStorage={getItem:()=>raw,setItem:(k,s)=>{raw=s}};
  load('save',c);const save=c.window.ParlorSave;assert.equal(save.load(),null);
  assert.equal(save.save({v:1}),false);assert.equal(raw,'{');assert.ok(save.notice());
  c.localStorage.getItem=()=>{throw Error()};assert.equal(save.load(),null);
  assert.equal(save.save({}),false);
});
test('TapDB is off until the player opts in',async()=>{
  let count=0;
  const ctx=env({getTapDBDataAnalysisManager:()=>({initialize:o=>o.success(),logEvent(){count++}})},{analytics:true});
  const p=ctx.window.ParlorPlatform;await p.track('match_start',{},false);assert.equal(count,0);
  await p.track('match_start',{},true);await p.track('match_finish',{},false);assert.equal(count,1);
});
