'use strict';
const {chromium}=require('playwright-core'),{serve}=require('../ops/server.cjs');
const path=require('node:path'),assert=require('node:assert/strict');
const project=path.resolve(__dirname,'..'),root=path.join(project,'dist/douxian'),E=require(path.join(project,'src/engine.js'));
async function main(){
  const game=E.newRealm(25);
  game.id=Date.now()-10000;
  for(let round=1;round<=4;round++){
    for(let p=0;p<4;p++)E.autoArrange(game,p,1);
    E.reveal(game);
    if(round!==4){E.ascend(game);E.discardRealm(game,[[],...[1,2,3].map(p=>E.aiDiscard(game,p))]);}
  }
  const save={v:1,active:game,sessionDifficulty:1,prefs:{sound:false,voice:false,speed:2},history:[50,-100,13].map((score,i)=>({
    mode:'realm',id:i+1,seed:i+1,time:Date.now()-60000*(i+1),score,win:score>0,label:'样例',difficulty:1
  }))};
  const server=await serve(root);let browser;
  try{
    browser=await chromium.launch(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'msedge'});
    const page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true});
    page.setDefaultTimeout(6000);
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(start=>{
      localStorage.setItem('douxian.taptap.v1',JSON.stringify(start));
      window.submissions=[];
      window.tap={
        createRewardedVideoAd(){return {onLoad(){},onClose(fn){this.done=fn},onError(){},load(){return Promise.resolve()},show(){this.done({isEnded:true});return Promise.resolve()}}},
        getLeaderboardManager(){return {submitScores({scores,callback}){
          window.submissions.push(scores.map(row=>row.score));
          callback.onSuccess({results:scores.map(row=>({leaderboardId:row.leaderboardId,scoreResult:{rawScore:row.score}}))});
        }}}
      };
    },save);
    await require('./mock-config.cjs')(page,{boards:{single:'mock1',average:'mock5'},ads:true,analytics:false,shareTemplate:''});
    await page.goto('http://127.0.0.1:'+server.address().port+'/douxian/');
    const by=k=>page.locator('[data-action="'+k+'"]:visible').first();
    const act=k=>by(k).tap();
    const state=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('douxian.taptap.v1')));
    await act('resume');await act('next-round');await act('publish-score');
    assert.deepEqual(await page.evaluate(()=>window.submissions),[[game.scores[0]]]);
    await act('tap-ad');await act('use-ticket');
    for(let i=0;i<4;i++){
      if(await by('discard').count()){
        await page.locator('.hand [data-card]').first().tap();
        await act('discard');
      }
      await act('auto-arrange');await act('commit');await act('skip-reveal');await act('next-round');
    }
    const result=await state(),scores=result.history.map(x=>x.score);
    assert.equal(scores.length,5);assert.equal(scores[1],game.scores[0]);
    assert.notEqual(scores[0],scores[1]);assert.equal(result.history[0].rematchOf,game.id);
    const total=scores.reduce((a,b)=>a+b,0),mean=total/5,win=result.history.filter(h=>h.win).length*20;
    await by('tap-ad').waitFor();
    assert.equal(await page.locator('.rematch-delta').innerText(),'上次 -138\n再战多 956 分');
    await page.screenshot({path:path.join(project,'reports','five-end.png'),animations:'disabled'});
    await act('publish-score');assert.deepEqual(await page.evaluate(()=>window.submissions),[[scores[1]],[scores[0],Math.round(mean)]]);
    await act('finish-home');await act('ranks');
    await page.locator('[data-board=average]').first().tap();
    const label=await page.locator('.ladder-row strong').first().textContent();
    assert.equal(Number(label.replace(/,/g,'')),mean);
    await page.screenshot({path:path.join(project,'reports','five-average.png'),animations:'disabled'});
    await act('close');await act('records');
    const shown=await page.locator('.stats strong').allTextContents();
    assert.equal(shown[0],'5');assert.equal(shown[1],win+'%');assert.equal(Number(shown[2].replace(/,/g,'')),total);
    await page.screenshot({path:path.join(project,'reports','five-records.png'),animations:'disabled'});
    assert.deepEqual(errors,[]);
    console.log('PASS 5 matches including original and rematch',JSON.stringify({scores,total,mean,win,submitted:await page.evaluate(()=>window.submissions)}));
    // Replay the saved fourth-round result with a slow, empty ad response.
    await page.reload();
    await page.evaluate(()=>{
      window.tap.createRewardedVideoAd=()=>({
        onLoad(){},onClose(){},onError(fn){window.noFill=fn;},
        load(){},show(){throw Error('unexpected playback');}
      });
    });
    await act('resume');await act('next-round');
    await by('tap-ad').waitFor();
    // Wait for the result panel's entrance animation before comparing hit areas.
    await by('again').tap({trial:true});
    const before=await by('again').boundingBox();
    assert.equal(await by('tap-ad').isEnabled(),false);
    await page.evaluate(()=>window.noFill({errCode:1004}));
    assert.match(await by('tap-ad').innerText(),/暂不可用/);
    assert.equal(await by('tap-ad').isEnabled(),false);
    assert.deepEqual(await by('again').boundingBox(),before);
    await act('again');await by('auto-arrange').waitFor();
    assert.equal((await state()).tickets.length,0);
    assert.deepEqual(errors,[]);
    console.log('PASS no ad inventory, stable free-game button and no unearned tickets');
  }finally{await browser?.close();server.close()}
}
main().catch(e=>{console.error(e);process.exitCode=1});
