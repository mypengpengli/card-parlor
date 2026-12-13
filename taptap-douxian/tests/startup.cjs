'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core'),{serve}=require('../ops/server.cjs');
const dir=path.resolve(__dirname,'../dist/douxian');
const initial=fs.readFileSync(path.join(dir,'index.html'),'utf8');
const parse=require('acorn').parse;
assert.doesNotMatch(initial,/<script [^>]*src=|<link rel="stylesheet"/);
for(const [,source] of initial.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))parse(source,{ecmaVersion:2017});
async function run(){
  const server=await serve(dir);
  const url='http://127.0.0.1:'+server.address().port+'/douxian/index.html';
  let browser;
  try{
    browser=await chromium.launch(process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'msedge'});
    for(const scenario of ['no-bridge','storage-denied','old-save','corrupt','fault']){
      const page=await browser.newPage({viewport:{width:800,height:360},isMobile:true,hasTouch:true});
      const errors=[];
      page.setDefaultTimeout(5000);
      page.on('pageerror',e=>errors.push(e.message));
      await page.addInitScript(kind=>{
        const key='douxian.taptap.v1';
        if(kind==='storage-denied')Object.defineProperty(window,'localStorage',{get(){throw Error('denied')}});
        if(kind==='corrupt')localStorage.setItem(key,'{');
        window.matchMedia=undefined;
        Array.prototype.flat=undefined;
        if(kind==='old-save')localStorage.setItem(key,JSON.stringify({v:1,history:[{mode:'realm',id:12,time:1,score:84,win:true,difficulty:1,label:'第 1 名'}],prefs:{motion:false},active:null}));
        window.tap={getWindowInfo(){throw Error('no bridge')},onHide(){throw Error('unavailable')},onShow(){throw Error('unavailable')}};
      },scenario);
      if(scenario==='fault'){
        await page.route('**/index.html',route=>route.fulfill({contentType:'text/html; charset=utf-8',body:initial.replace('<script data-unit="app.js">','<script data-unit="app.js">throw Error("synthetic failure");')}));
        await page.goto(url);
        await page.locator('.boot-failed a').waitFor();
        assert.match(await page.locator('#boot-state').textContent(),/app/);
        await page.unroute('**/index.html');
        await page.locator('.boot-failed a').tap();
        await page.locator('.shrine').waitFor();
        assert.deepEqual(errors,['synthetic failure']);
      }else{
        await page.route('**/*',route=>route.request().isNavigationRequest()?route.continue():route.abort());
        await page.goto(url,{waitUntil:'domcontentloaded'});
        await page.locator('.shrine').waitFor();
        if(['storage-denied','corrupt'].includes(scenario))assert.match(await page.locator('.save-note').textContent(),/本次仅在页面保留/);
        if(scenario==='old-save'){
          await page.locator('[data-action=records]').tap();
          assert.match(await page.locator('.record').innerText(),/84/);
          await page.locator('[data-action=lobby]').first().tap();
        }
        await page.locator('[data-action=intro-realm]').tap();
        await page.locator('[data-action=start]').tap();
        await page.locator('.planning').waitFor();
        if(scenario==='corrupt')assert.equal(await page.evaluate(()=>localStorage.getItem('douxian.taptap.v1')),'{');
        assert.deepEqual(errors,[]);
      }
      console.log('PASS startup',scenario);
      await page.close();
    }
  }finally{await browser?.close();server.close()}
}
run().catch(e=>{console.error(e);process.exitCode=1});
