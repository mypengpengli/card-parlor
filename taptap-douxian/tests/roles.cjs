'use strict';
const {chromium}=require('playwright-core'),{serve}=require('../ops/server.cjs');
const path=require('node:path'),assert=require('node:assert/strict');
(async()=>{
  const server=await serve(path.resolve(__dirname,'../dist/douxian'));
  let browser;
  try{
    browser=await chromium.launch(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'msedge'});
    const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,reducedMotion:'reduce'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    page.setDefaultTimeout(4000);
    // Exercise the actual release configuration. Only the native bridge is simulated.
    await page.clock.install();
    await page.addInitScript(()=>{
      window.adsShown=0;window.sent=[];window.adOpts=[];
      const listeners={Load:new Set(),Close:new Set(),Error:new Set()};
      const singleton={
        load(){listeners.Load.forEach(f=>f());return Promise.resolve();},
        show(){
          window.adsShown++;
          const callbacks=[...listeners.Close];
          if(callbacks.length!==1)throw Error('Duplicate ad handlers');
          callbacks.forEach(f=>f({isEnded:window.adsShown>1}));
          callbacks.forEach(f=>f({isEnded:true}));
          return Promise.resolve();
        }
      };
      for(const type of Object.keys(listeners)){
        singleton['on'+type]=fn=>listeners[type].add(fn);
        singleton['off'+type]=fn=>listeners[type].delete(fn);
      }
      window.adHandlers=()=>Object.values(listeners).map(s=>s.size);
      window.tap={
        onHide(fn){window.goBackground=fn;},onShow(fn){window.goForeground=fn;},
        createRewardedVideoAd(opts){window.adOpts.push(opts);return singleton;},
        getLeaderboardManager(){return {submitScores({scores,callback}){
          window.sent.push(scores.map(row=>row.leaderboardId));
          callback.onSuccess({results:scores.map(row=>({leaderboardId:row.leaderboardId,scoreResult:{rawScore:row.score}}))});
        }};}
      };
    });
    const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('douxian.taptap.v1')));
    const btn=k=>page.locator('[data-action="'+k+'"]:visible').first();
    const act=k=>btn(k).tap();
    await page.goto('http://127.0.0.1:'+server.address().port+'/douxian/');
    const config=await page.evaluate(()=>window.DouxianConfig);
    assert.equal(config.ads,true);
    assert.equal(config.version,require('../package.json').version);
    const commit=async()=>{await act('auto-arrange');await act('commit');await act('skip-reveal');await btn('next-round').waitFor();};
    await act('hero-hall');await page.locator('.hero-tile').nth(3).tap();
    assert.equal(await btn('hero-rent').count(),0);
    await act('hero-preview');await act('close');
    await page.evaluate(()=>goBackground());
    await page.clock.fastForward(65000);
    await page.evaluate(()=>goForeground());
    await act('intro-realm');await act('start');
    for(let i=0;i<4;i++){
      if(await btn('discard').count())await act('discard');
      await commit();await act('next-round');
    }
    await btn('again').waitFor();
    assert.equal(await btn('tap-ad').count(),0);
    assert.ok((await state()).introMs<60000);
    await act('finish-home');await page.reload();
    await act('hero-hall');await page.locator('.hero-tile').nth(3).tap();
    assert.equal(await btn('hero-rent').count(),0);
    assert.deepEqual(await page.evaluate(()=>adOpts),[]);
    await act('close');await page.clock.fastForward(61000);
    console.log('PASS first match, foreground time, background pause and persisted ad protection');
    await act('hero-hall');await page.locator('.hero-tile').nth(3).tap();
    assert.equal(await page.evaluate(()=>adsShown),0);
    await act('hero-rent');await btn('hero-rent').waitFor();
    assert.equal((await state()).prefs.journey?.rent?.[3],undefined);
    const t=await page.evaluate(()=>Date.now());await act('hero-rent');await btn('hero-play').waitFor();
    const until=(await state()).prefs.journey.rent[3];
    assert.deepEqual(await page.evaluate(()=>adHandlers()),[0,0,0]);
    assert.deepEqual(await page.evaluate(()=>adOpts),[{orientation:'landscape'},{orientation:'landscape'}]);
    assert(until>=t+86400000&&until<t+86410000);
    await act('hero-play');const original=(await state()).active;
    assert.equal(original.party[0],3);
    assert.equal(await btn('hero-quick').count(),0);
    assert.equal(await btn('hero-rewind').count(),0);
    assert.match(await page.locator('.hero-trigger').textContent(),/结算时可用/);
    await commit();const before=(await state()).active;
    assert.equal(await page.locator('.cast-finger').count(),0);
    assert.match(await btn('hero-rewind').textContent(),/回溯本轮/);
    await act('hero-rewind');
    const after=(await state()).active;
    assert.equal(after.results.length,0);assert.deepEqual(after.scores,[0,0,0,0]);
    await page.reload();await act('resume');await commit();assert.deepEqual((await state()).active.boards.slice(1),before.boards.slice(1));
    assert.equal(await btn('hero-rewind').count(),0);await act('next-round');
    for(let i=2;i<=4;i++){
      if(await btn('discard').count())await act('discard');
      await commit();await act('next-round');
    }
    await act('publish-score');assert.deepEqual(await page.evaluate(()=>sent),[[config.magicBoards.single]]);
    assert.equal(await page.evaluate(()=>adsShown),0);
    await act('tap-ad');await btn('tap-ad').waitFor();
    assert.equal((await state()).tickets.length,0);
    await act('tap-ad');await btn('use-ticket').waitFor();
    assert.equal((await state()).tickets.length,1);
    assert.deepEqual(await page.evaluate(()=>adHandlers()),[0,0,0]);
    await act('use-ticket');const replay=(await state()).active;
    assert.equal(replay.seed,original.seed);
    assert.deepEqual(replay.party,original.party);
    assert.deepEqual(replay.spent,[0,0,0,0]);assert.notEqual(replay.id,original.id);
    assert.equal((await state()).prefs.castGuideSeen[3],true);
    await page.clock.setFixedTime(new Date(until+200));
    await page.reload();await act('hero-hall');await btn('hero-rent').waitFor();
    await act('close');await act('resume');assert.equal((await state()).active.party[0],3);
    assert.deepEqual(errors,[]);
    console.log('PASS early close, 24-hour unlock, rewind, independent board, rematch, expiry and resume');
    await require('./cast-guide.cjs')(browser,'http://127.0.0.1:'+server.address().port+'/douxian/');
  }finally{await browser?.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1});
