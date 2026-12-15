'use strict';
const {chromium}=require('playwright-core'),{serve}=require('../ops/server.cjs');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),report=path.join(root,'reports');
fs.mkdirSync(report,{recursive:true});
async function run(){
  const server=await serve(path.join(root,'dist/douxian'));
  const url='http://127.0.0.1:'+server.address().port+'/douxian/';
  let browser,page;
  try{
    const options=process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'msedge'};
    browser=await chromium.launch({...options,headless:true});
    const errors=[];
    async function create(viewport,mock=false){
      page=await browser.newPage({viewport,hasTouch:true});
      page.setDefaultTimeout(5000);
      page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)});
      page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
      if(mock){
        await page.clock.install();
        await require('./mock-config.cjs')(page,{version:'test',ads:true,analytics:true,boards:{single:'one',average:'five'},shareTemplate:'test'});
        await page.addInitScript(()=>{
          const hooks={hide:[],show:[]};
          window.logs=[]; window.ads=[];window.remote=[];window.lifecycle=hooks;
          window.tap={
            getWindowInfo(){return {windowWidth:innerWidth,windowHeight:innerHeight,safeArea:{top:0,bottom:innerHeight-12,left:42,right:innerWidth-28}}},
            onShow(fn){hooks.show.push(fn)},onHide(fn){hooks.hide.push(fn)},vibrateShort(){},
            getTapDBDataAnalysisManager(){return {initialize(o){o.success()},logEvent({eventName}){logs.push(eventName)}}},
            createRewardedVideoAd(args){
              const ad={args,onLoad(f){this.loaded=f},onClose(f){this.close=f},onError(f){this.error=f},
                load(){return Promise.resolve()},show(){setTimeout(()=>{this.close({isEnded:!window.quitAd});this.close({isEnded:true})},45);return Promise.resolve()}};
              ads.push(ad);return ad;
            },
            getLeaderboardManager(){return {
              openLeaderboard({leaderboardId,callback}){remote.push(leaderboardId);callback.onSuccess()},
              submitScores({scores,callback}){remote.push(scores);callback.onSuccess({results:scores.map(s=>({...s,scoreResult:{rawScore:s.score}}))})}
            }},
            showShareboard(o){remote.push('share');o.success()}
          };
        });
      }
      await page.goto(url);
      await page.locator('.shrine').waitFor();
    }
    const sel=key=>'[data-action="'+key+'"]';
    const act=key=>page.locator(sel(key)+':visible').first().tap();
    const has=key=>page.locator(sel(key)+':visible').count();
    async function snap(name){
      await page.waitForTimeout(330);
      return page.screenshot({path:path.join(report,name+'.png')});
    }
    const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('douxian.taptap.v1')));
    async function inside(key){
      const b=await page.locator(sel(key)+':visible').first().boundingBox();
      assert.ok(b&&b.x>=-1&&b.y>=-1&&b.x+b.width<=page.viewportSize().width+1&&b.y+b.height<=page.viewportSize().height+1,key+' clipped '+JSON.stringify(b));
    }
    async function playMatch(mock){
      await act('intro-realm');
      assert.deepEqual(await page.locator('.step-world em').allTextContents(),['2 张','3 张','5 张']);
      await snap(mock?'mobile-intro':'intro');
      await act('intro-help');
      for(const idx of [0,1,2,3]){
        const scope=page.locator('.modal .jade-guide');
        await scope.locator(sel('rule-page')).nth(idx).tap();
        assert.equal(await scope.locator('.guide-sheet:visible').count(),1);
        assert.equal(await scope.locator('.guide-sheet').nth(idx).isVisible(),true);
        if(idx===2)assert.equal(await scope.locator('.rule-table tbody tr').count(),9);
        assert.ok(await page.locator('.modal').evaluate(el=>el.scrollHeight<=el.clientHeight+1),'guide clipped '+idx);
        if(mock)await snap('guide-'+idx);
      }
      await act('close');
      await page.locator('.gate').waitFor();
      await page.keyboard.press('Shift+Tab');
      assert.ok(await page.evaluate(()=>!!document.activeElement.closest('.modal')));
      await act('start');
      await page.locator('.planning').waitFor();
      await inside('commit');
      if(mock){
        const settings=await page.locator('.game-tools '+sel('settings')).boundingBox();
        assert.ok(settings.x+settings.width<page.viewportSize().width-100,'host collision');
        await page.evaluate(()=>lifecycle.hide.forEach(fn=>fn()));
        await page.evaluate(()=>lifecycle.show.forEach(fn=>fn()));
      }
      const first=await state();
      const zone=page.locator('[data-action="put"][data-zone="0"] .slot').first();
      if(mock){
        const undo=await page.locator(sel('undo-board')).boundingBox();
        for(let i=0;i<10;i++){
          await zone.tap();await zone.tap();
          await page.touchscreen.tap(undo.x+undo.width/2,undo.y+undo.height/2);
          assert.equal((await state()).active.boards[0][0].length,0,'rapid undo '+i);
        }
      }
      await zone.tap();
      assert.equal(await page.locator('.hand .selected').count(),2);
      assert.equal(await zone.locator('b').count(),1);
      assert.equal(await page.locator('.hand-heading em').textContent(),'已选 2 张');
      await snap(mock?'mobile-hint':'hint');
      await zone.tap();
      assert.equal((await state()).active.boards[0][0].length,2);
      await act('undo-board');
      assert.equal((await state()).active.boards[0][0].length,0);
      await act('leave');await act('pause-home');const saved=(await state()).active;
      await page.reload();await act('resume');
      assert.equal((await state()).active.seed,saved.seed);
      for(let r=1;r<=4;r++){
        if(await has('discard'))await act('discard');
        assert.equal((await state()).active.round,r);
        if(r===2){
          await page.locator('#fx .fx-screen').waitFor({state:'detached'});
          await page.locator('#voice-caption.show').waitFor({state:'detached'});
          await snap(mock?'mobile-arrange':'desktop-arrange');
        }
        await act('auto-arrange');await page.locator(sel('commit')+':enabled').waitFor();
        await act('commit');await page.locator(sel('skip-reveal')).waitFor();
        if(r===1){
          await page.locator('.in-combat').first().waitFor();
          await page.waitForTimeout(365);
          await act('pause-reveal');await snap(mock?'mobile-battle':'desktop-battle');await act('pause-reveal');
        }
        await act('skip-reveal');
        await page.locator(sel('next-round')).waitFor();
        if(r===2){await act('study-now');await act('study-suggest');await act('close')}
        await act('next-round');
      }
      await page.locator(sel('again')).waitFor();
      assert.equal((await state()).history.length,1);
      if(mock){
        await page.locator(sel('tap-ad')).waitFor();
        await snap('end-mock');
        await act('publish-score');await act('tap-share');await act('tap-ad');
        await page.locator(sel('use-ticket')).waitFor();
        assert.equal((await state()).tickets.length,1);
        assert.equal((await state()).tickets[0].source,first.active.id);
        assert.equal((await state()).history.length,1);
        assert.equal(await has('tap-ad'),0);
        assert.equal(await page.evaluate(()=>remote.length),2);
        const logs=await page.evaluate(()=>window.logs);
        assert.equal(logs.filter(x=>x==='round_complete').length,4);
        assert.equal(logs.filter(x=>x==='match_finish').length,1);
        assert.equal(logs.filter(x=>x==='video_close').length,1);
      }else{
        assert.equal(await has('tap-ad'),0);assert.equal(await has('publish-score'),0);
        await snap('end');
      }
      assert.equal(await has('study-round-end'),4);
      const finished=await state();
      for(const index of [1,0,3]){
        await page.locator(sel('study-round-end')).nth(index).tap();
        assert.equal(await page.locator(sel('study-round')+'.chosen').getAttribute('data-index'),String(index));
        await act('close');
      }
      assert.deepEqual((await state()).history,finished.history);
      await act('final-review');await act('close');
      if(mock){
        await snap('reward');
        await act('use-ticket');await page.locator('.planning').waitFor();
        const replay=await state();
        assert.equal(replay.tickets.length,0);
        assert.equal(replay.active.rematchOf,first.active.id);
        assert.notEqual(replay.active.id,first.active.id);
        assert.equal(replay.sessionDifficulty,first.sessionDifficulty);
        for(const key of ['seed','hands','stock'])assert.deepEqual(replay.active[key],first.active[key],key);
        await page.reload();await act('resume');await snap('rematch');
        assert.equal((await state()).active.id,replay.active.id);
        for(let r=1;r<=4;r++){
          if(await has('discard'))await act('discard');
          await act('auto-arrange');await page.locator(sel('commit')+':enabled').waitFor();
          await act('commit');await act('skip-reveal');await act('next-round');
        }
        await page.locator(sel('again')).waitFor();
        const records=(await state()).history;
        assert.equal(records.length,2);
        assert.equal(records[0].rematchOf,records[1].id);
        assert.equal(records[0].seed,records[1].seed);
        assert.equal(records[0].id,replay.active.id);
        assert.match(records[0].label,/再战/);
        assert.deepEqual(records[1],finished.history[0]);
        await snap('rematch-end');
        assert.match(await page.locator('.rematch-delta').textContent(),/上次.*再战/);
        await act('publish-score');
        assert.deepEqual(await page.evaluate(()=>remote),[[{leaderboardId:'one',score:records[0].score}]]);
        await act('study-round-end');await act('close');
        assert.deepEqual((await state()).history,records);
        assert.equal(await has('publish-score'),0);
        await page.evaluate(()=>{window.quitAd=true});
        await act('tap-ad');await page.locator(sel('tap-ad')+':enabled').waitFor();
        assert.equal((await state()).tickets.length,0);
        await page.evaluate(()=>{window.quitAd=false});
        await act('tap-ad');await page.locator(sel('use-ticket')).waitFor();
      }
      await act('again');await page.locator('.planning').waitFor();
      assert.equal((await state()).active.round,1);
      await act('leave');await act('pause-home');
      if(mock){
        await page.reload();await page.locator(sel('tickets')).waitFor();
        await inside('tickets');await snap('ticket-home');
        await act('tickets');await snap('tickets');
        const before=await state();
        await act('use-ticket');await act('back-to-tickets');await act('close');
        assert.deepEqual(await state(),before);
        await act('tickets');await act('use-ticket');
        await page.evaluate(()=>{window.origSave=Storage.prototype.setItem;Storage.prototype.setItem=()=>{throw Error('storage unavailable')}});
        await act('confirm-ticket');
        assert.equal(await has('confirm-ticket'),1);
        assert.deepEqual(await state(),before);
        await page.evaluate(()=>{Storage.prototype.setItem=window.origSave});
        await act('confirm-ticket');
        await page.locator('.planning').waitFor();
        assert.equal((await state()).tickets.length,0);
        assert.equal((await state()).active.seed,first.active.seed);
        assert.equal((await state()).active.rematchOf,before.history[0].id);
        await act('leave');await act('pause-home');
        assert.equal(await has('tickets'),0);
        assert.equal((await state()).history.length,2);
      }
      await act('ranks');await act('rank-board');if(mock)await snap('ranks');await act('close');
      await act('records');if(mock)await snap('records');await act('study-history');await act('close');
      if(errors.length)throw Error(errors.join('\n'));
    }
    await create({width:1280,height:720});await page.waitForTimeout(640);await snap('home');
    await act('hero-fan');
    assert.equal(await page.locator('.hero-tile').count(),6);
    assert.equal(await page.locator('.hero-tile.dimmed').count(),3);
    for(let id=0;id<6;id++){
      await page.locator('.hero-tile').nth(id).tap();
      const h=await page.evaluate(i=>ParlorHeroes.characters[i],id);
      assert.equal(await page.locator('.hero-paint strong').textContent(),h.name);
      assert.equal(await page.locator('.hero-lore p').textContent(),h.desc);
      assert.equal(await page.locator(sel('hero-play')).count(),Number(id<3));
      assert.equal(await page.locator(sel('hero-rent')).count(),0);
    }
    await act('close');
    await act('hero-hall');await snap('roster');await act('close');
    await playMatch(false);
    await page.close();
    await create({width:844,height:390},true);await page.waitForTimeout(640);await snap('mobile');
    await act('settings');await act('analytics');await snap('settings');
    assert.ok(await page.locator('.modal').evaluate(el=>el.scrollHeight<=el.clientHeight+1),'settings clipped');
    await act('close');
    await page.clock.fastForward(61000);
    await act('hero-fan');await snap('mobile-roster');
    await page.locator('.hero-tile').nth(3).tap();
    assert.equal(await has('hero-rent'),0,'time alone cannot open an ad before finishing a match');
    assert.equal(await has('hero-preview'),1);
    assert.equal(await page.evaluate(()=>ads.length),0);
    await act('close');
    await playMatch(true);await page.close();
    await create({width:390,height:844});
    await inside('intro-realm');await act('intro-realm');await act('start');await inside('commit');await snap('portrait');
    await page.setViewportSize({width:667,height:375});
    await page.waitForFunction(()=>!window.ParlorStage.rotated);
    await inside('commit');
    await act('auto-arrange');await act('commit');await act('skip-reveal');
    await page.reload();await act('resume');await page.locator(sel('next-round')).waitFor();
    await act('next-round');assert.equal((await state()).active.round,2);
    assert.deepEqual(errors,[]);
    console.log('PASS desktop, landscape mobile (Tap mock), 10 fast undos, rotated portrait, resume after reload, ads, ranks, replay and rematch');
  }catch(e){
    if(page&&!page.isClosed()){
      console.error(await page.locator('body').innerText().then(t=>t.slice(-310)));
      await page.screenshot({path:path.join(report,'failure.png')});
    }
    throw e;
  }finally{await browser?.close();server.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1});
