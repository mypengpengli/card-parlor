const fs=require('fs'),path=require('path'),assert=require('assert/strict'),{chromium}=require('../../taptap-douxian/node_modules/playwright-core'),{serve}=require('../../taptap-douxian/ops/server.cjs');
(async()=>{
const base='card-parlor-dist-v'+require('../../package.json').version,folder='diagnostics/card-parlor/';
const browser=await chromium.launch({...(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'msedge'})}),srv=await serve(path.resolve(base));
const page=await browser.newPage({viewport:{width:1060,height:540},hasTouch:true,reducedMotion:'reduce'});
const errors=[];page.on('pageerror',e=>{errors.push(String(e));console.log(e.stack?.slice(0,450));});page.setDefaultTimeout(3000);
const btn=a=>page.locator('[data-action="'+a+'"]').first(),go=async a=>{await btn(a).tap();await page.waitForTimeout(50);},shot=async tag=>{await page.waitForTimeout(230);await page.screenshot({path:folder+'x-'+tag+'.png'});};
try{
await page.addInitScript(()=>{
window.calls=[];window.xhs={launchOptions:{miniToolEnv:{buildVersion:9560000}},miniTool:{
 getStorage:async({key})=>({data:JSON.parse(localStorage.getItem(key)||'null')}),setStorage:async({key,data})=>{localStorage.setItem(key,JSON.stringify(data));return {errMsg:'setStorage:ok'};},
 getRankList:async x=>{calls.push(x);return {data:[]}},getMyRank:async x=>({status:'NO_SCORE'}),submitScore:async x=>{calls.push(x);return x;},rewardAuthor:async()=>({}),share:async x=>{window.shared=x.image_resource;return {}},interactionOpenApi:async x=>{calls.push(x);return {}}
}};
});
await page.goto('http://127.0.0.1:'+srv.address().port+'/');await btn('hero-hall').waitFor();

const state=()=>page.evaluate(()=>JSON.parse(JSON.parse(localStorage.getItem('card-parlor-save-v1'))));
const play=async n=>{for(let i=0;i<n;i++){
 if(await btn('discard').count())await go('discard');
 await go('auto-arrange');await go('commit');await btn('skip-reveal').waitFor();await go('skip-reveal');await go('next-round');
}};
assert.equal(await page.title(),'斗仙卡');
assert.equal(await page.locator('.shrine .playing-card, .dd-entry, [data-action=intro-dd]').count(),0);
assert.doesNotMatch(await page.locator('.shrine').innerText(),/牌|地主|小馆|♠|♦|♥|♣/);
assert.equal(await page.evaluate(()=>typeof Parlor.newDD),'undefined');
await go('hero-fan');assert.equal(await page.locator('.hero-tile').count(),6);await go('close');
await go('records');assert.equal(await btn('dd-records').count(),0);await go('lobby');
await go('intro-realm');await go('difficulty');await go('close');
await shot('home');
await page.setViewportSize({width:900,height:1200});await shot('cover');
await page.setViewportSize({width:390,height:844});await go('hero-pick');await shot('portrait');
await page.locator('[data-action=hero-select]').nth(2).tap();await go('hero-play');await go('hero-skill');
await page.reload();await go('resume');await go('hero-take');await go('hero-give');await go('hero-exchange');await page.setViewportSize({width:960,height:540});
const g=(await state()).active;
assert.equal(g.spent[0],1);await play(4);
await shot('finish');await go('share-result');const poster=await page.evaluate(()=>shared);fs.writeFileSync(folder+'x-share.png',Buffer.from(poster.split(',')[1],'base64'));
await go('publish-score');await go('ranks');await shot('ranks');await go('close');await go('hero-retry');
assert.deepEqual(await page.evaluate(()=>calls.filter(x=>x.score!==undefined).map(x=>x.board)),[3]);const retry=(await state()).active;
assert.equal(g.seed,retry.seed);assert.deepEqual(g.party,retry.party);assert.notEqual(g.id,retry.id);
await page.reload();await go('hero-day');await go('hero-daily');const daily=(await state()).active;
await play(4);await go('publish-score');await go('again');await go('hero-daily');
assert.deepEqual(daily.hands,(await state()).active.hands);
assert.deepEqual(await page.evaluate(()=>calls.filter(x=>x.score!==undefined).map(x=>x.board)),[5]);await page.reload();await shot('resume');assert.equal(await btn('intro-dd').count(),0);

await require('./cast-guide.cjs')(page);
assert.deepEqual(errors,[]);console.log('ok');
}catch(e){console.error(e.message.slice(0,600),await page.locator('body').innerText().then(t=>t.slice(0,450)));await shot('error');process.exitCode=1}
finally{await browser.close();srv.close()}})()
