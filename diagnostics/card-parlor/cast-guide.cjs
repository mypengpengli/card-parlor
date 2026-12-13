'use strict';
const assert=require('node:assert/strict');
module.exports=async function checkCastGuide(page){
  const pick=a=>page.locator('[data-action="'+a+'"]').first();
  const tap=async a=>{await pick(a).tap();};
  const seen=()=>page.locator('.cast-guide').count();
  const noSkill=async()=>{
    assert.equal(await seen(),0);
    assert.equal(await pick('hero-quick').count(),0);
    assert.equal(await pick('hero-skill').count(),0);
  };
  const playAs=async i=>{
    await tap('hero-hall');await page.locator('.hero-tile').nth(i).tap();await tap('hero-play');
  };
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.addInitScript(()=>{
    if(sessionStorage.castFixture)return;
    const initial={v:1,history:[],prefs:{voice:false,sound:false,motion:true,spells:true,journey:{games:10,wins:3,runs:5}}};
    localStorage.setItem('card-parlor-save-v1',JSON.stringify(JSON.stringify(initial)));
    sessionStorage.castFixture='1';
  });
  await page.reload();await page.setViewportSize({width:960,height:540});
  await playAs(0);
  const finger=page.locator('.cast-finger');
  assert.equal(await seen(),1);
  assert.equal(await finger.evaluate(el=>getComputedStyle(el).animationIterationCount),'2');
  assert.equal(await finger.evaluate(el=>getComputedStyle(el).pointerEvents),'none');
  await page.waitForFunction(()=>document.querySelector('.cast-finger')?.getAnimations()?.[0]?.currentTime>630);
  await page.screenshot({path:'diagnostics/card-parlor/x-guide.png'});
  await page.waitForFunction(()=>!document.querySelector('.cast-finger').getAnimations().length);
  assert.equal(await finger.evaluate(el=>getComputedStyle(el).opacity),'0');
  // Exercise both card layouts and both phone orientations. The same tap must hit
  // the right button even after the viewport has rotated.
  for(const [width,height] of [[960,540],[844,390],[390,844],[667,375],[900,1200]]){
    await page.setViewportSize({width,height});
    await page.waitForFunction(()=>window.ParlorStage.rotated===(innerHeight>innerWidth));
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
    for(const key of ['hero-quick','hero-skill','auto-arrange','commit','settings']){
      const free=await pick(key).evaluate(el=>{
        const r=el.getBoundingClientRect();
        return r.top>=0&&r.left>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&[.2,.5,.8].every(p=>el.contains(document.elementFromPoint(r.x+p*r.width,r.y+p*r.height)));
      });
      assert(free,width+' x '+height+' blocked '+key);
    }
  }
  await tap('hero-quick');await tap('hero-pass');assert.equal(await seen(),0);
  await tap('auto-arrange');await pick('commit').waitFor();await tap('reset-board');
  assert.equal(await seen(),0);
  await page.reload();await tap('resume');assert.equal(await seen(),0);await tap('hero-skill');await tap('hero-give');await tap('hero-exchange');await noSkill();
  await page.reload();await playAs(1);await noSkill();assert.match(await page.locator('.hero-trigger').textContent(),/自动护体/);
  await page.reload();await playAs(3);await noSkill();
  await tap('auto-arrange');await tap('commit');await tap('skip-reveal');
  assert.equal(await seen(),1);assert.equal(await pick('hero-quick').count(),0);
  await tap('hero-rewind');await noSkill();
  await page.reload();await page.setViewportSize({width:390,height:844});await playAs(4);
  assert.equal(await seen(),1);assert.match(await pick('hero-quick').textContent(),/看 2 张/);
  await tap('hero-quick');assert.equal(await page.locator('[data-action=hero-take]').count(),2);
  await tap('hero-pass');await noSkill();
  await page.emulateMedia({reducedMotion:'reduce'});await page.reload();await playAs(5);
  assert.equal(await finger.count(),0);
  assert.match(await pick('hero-skill').textContent(),/点此施法/);
  assert.match(await pick('hero-quick').textContent(),/看 3 张/);
  await tap('auto-arrange');await tap('commit');await tap('skip-reveal');await tap('next-round');
  assert.equal(await seen(),0);await tap('hero-quick');assert.equal(await page.locator('[data-action=hero-take]').count(),3);
  await tap('hero-pass');await noSkill();
  console.log('PASS cast guide, both controls, passive, rewind, redraw, resume, discard, reduced motion and five viewports');
};
