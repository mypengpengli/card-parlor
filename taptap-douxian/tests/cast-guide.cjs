'use strict';
const assert=require('node:assert/strict');
const path=require('node:path');

// TapTap reserves space to the right of the game toolbar, even in a narrow WebView.
module.exports=async function testCastGuide(browser,url){
  const page=await browser.newPage({viewport:{width:667,height:375},hasTouch:true,reducedMotion:'no-preference'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(5000);
  const button=name=>page.locator('[data-action="'+name+'"]:visible').first();
  const tap=name=>button(name).tap();
  try{
    await page.addInitScript(()=>{window.tap={};});
    await page.goto(url);
    await page.locator('.wuxia-1').tap();
    await tap('hero-play');
    const finger=page.locator('.cast-finger');
    assert.equal(await finger.evaluate(el=>getComputedStyle(el).animationIterationCount),'2');
    await page.evaluate(()=>{
      for(const node of document.querySelectorAll('.cast-finger,.cast-guide span')){
        for(const a of node.getAnimations()){a.pause();a.currentTime=735;}
      }
    });
    await page.waitForTimeout(580);
    await page.screenshot({path:path.resolve(__dirname,'../reports/hero-controls.png')});
    for(const [width,height] of [[667,375],[568,320],[540,310],[844,390],[390,844],[960,540],[900,1200]]){
      await page.setViewportSize({width,height});
      await page.waitForFunction(()=>window.ParlorStage.rotated===(innerHeight>innerWidth));
      await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
      const margin=await page.evaluate(()=>{
        const find=s=>document.querySelector(s),trigger=find('.hero-trigger');
        const edge=trigger.offsetLeft+trigger.offsetWidth/2+parseFloat(getComputedStyle(find('.cast-finger')).width)+15;
        return find('.game-tools').offsetLeft-edge;
      });
      assert(margin>=0,'guide clearance '+margin+' at '+width+' x '+height);
      for(const key of ['hero-skill','hero-quick','commit','game-log','settings']){
        assert(await button(key).evaluate(el=>{
          const r=el.getBoundingClientRect();
          return [.2,.5,.8].every(t=>el.contains(document.elementFromPoint(r.x+t*r.width,r.y+t*r.height)));
        }),key+' covered at '+width+' x '+height);
      }
    }
    await tap('hero-quick');await tap('hero-pass');
    assert.equal(await finger.count(),0);
    await page.reload();await tap('resume');
    assert.equal(await finger.count(),0);
    await tap('hero-skill');await tap('hero-give');await tap('hero-exchange');
    assert.equal(await button('hero-quick').count(),0);
    assert.match(await page.locator('.hero-trigger').innerText(),/本局已用/);
    await page.reload();await page.locator('.wuxia-2').tap();await tap('hero-play');
    assert.match(await page.locator('.hero-trigger').innerText(),/自动护体/);
    assert.equal(await button('hero-quick').count(),0);
    assert.equal(await finger.count(),0);
    assert.deepEqual(errors,[]);
    console.log('PASS TapTap cast guide, both controls, persistence, passive and toolbar clearance at 7 sizes');
  }finally{await page.close();}
};
