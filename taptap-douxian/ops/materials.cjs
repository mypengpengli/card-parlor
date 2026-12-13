'use strict';
// Create store candidates locally. No network service or credentials are used to render the game.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const {serve}=require('./server.cjs'),{execute}=require('./cli.cjs');
const {version}=require('../package.json');
const {createHash}=require('node:crypto'),{unzipSync}=require('fflate');
process.chdir(path.resolve(__dirname,'..'));
const build='dist/douxian',folder='materials/screenshots-v'+version;
const file='douxian-taptap-v'+version+'.zip',zip='dist/'+file;
const delivery=path.resolve('../submission/斗仙牌-TapTap-v'+version);
const icon='materials/icon-jade.png';
function checkBuild(){
  const bytes=fs.readFileSync(zip);
  const sha=createHash('sha256').update(bytes).digest('hex');
  assert(fs.readFileSync(zip+'.sha256','utf8').startsWith(sha+' '),'Zip changed');
  const files=unzipSync(bytes);
  require('./payload.cjs').verifyPayload(files);
  for(const [name,content] of Object.entries(files))assert(fs.readFileSync('dist/'+name).equals(content),'Rebuild the release before taking screenshots');
}
// Use an actual deal. The seed, saved playback cursor and pause state let us
// reproduce an ordinary three-target contact without repainting any screen.
function scenes(){
  const E=require('../src/engine.js');
  const s=E.newRealm(25);
  function settle(s){
    for(let p=0;p<4;p++)E.autoArrange(s,p,1);
    E.reveal(s);
  }
  settle(s);E.ascend(s);E.discardRealm(s,[[],[],[],[]]);
  const layout=E.copy(s);
  settle(s);
  assert.equal(s.results[1].values[0][2].label,'同花顺');
  const fight=Object.assign(E.copy(s),{battleVersion:1,presentationStep:20,presentationPaused:true,presentationFraction:.55});
  const completed=E.newRealm(3);
  settle(completed);E.ascend(completed);E.discardRealm(completed,[[],[],[],[]]);settle(completed);
  return {fight,layout,completed};
}
const images=[['01-battle','仙界交锋'],['02-hand','三界布阵'],['03-study','换牌复盘'],['04-roster','角色选将']];
async function capture(){
  const server=await serve(path.resolve(build));
  let browser;
  try{
    const url='http://127.0.0.1:'+server.address().port+'/douxian/';
    const opts=process.env.BROWSER_PATH?{executablePath:process.env.BROWSER_PATH}:{channel:'msedge'};
    browser=await chromium.launch({...opts,headless:true});
    const {fight,layout,completed}=scenes();
    for(const [i,active] of [fight,layout,completed,null].entries()){
      const page=await browser.newPage({viewport:{width:1280,height:720},hasTouch:true});
      const errors=[];
      page.on('pageerror',e=>errors.push(e.message));
      page.on('response',r=>{if(r.status()>=400)errors.push(r.url())});
      page.setDefaultTimeout(6000);
      const act=a=>page.locator('[data-action="'+a+'"]:visible').first().tap();
      await page.addInitScript(s=>localStorage.setItem('douxian.taptap.v1',JSON.stringify(s)),{
        v:1,prefs:{voice:false,sound:false,spells:true,motion:true,speed:1,difficulty:1},active,history:[],sessionDifficulty:1
      });
      await page.goto(url);
      await page.evaluate(()=>document.fonts.ready);
      if(active)await act('resume');
      if(i===0){
        await page.locator('.battle-stage').waitFor();
        assert.equal(await page.locator('.losing').count(),3);
        await page.locator('.battle-tally.sweep').waitFor();
      }
      if(i===1){
        await page.locator('.zone[data-zone="2"] .slot').first().tap();
        assert.equal(await page.locator('.slot.preview-card').count(),2);
      }
      if(i===2){await act('study-now');await act('study-suggest');await page.locator('.study-diff .gain').waitFor();}
      if(i===3)await act('hero-hall');
      await page.waitForTimeout(i===3?855:700);
      assert.deepEqual(errors,[]);
      await page.screenshot({path:folder+'/'+images[i][0]+'.png'});
      await page.close();
    }
  }finally{await browser?.close();server.close();}
}
function validate(input,rule,count){
  const result=execute(['asset-library','+ai-image-validate',input,'--rule',rule,'--manifest','reports/'+rule+'.json','--json']);
  assert(result.valid&&result.candidates.length===count&&result.candidates.every(x=>x.valid),'Review reports/'+rule+'.json');
  console.log(rule,result.candidates.map(c=>c.width+'x'+c.height).join(', '),'PASS');
}
async function run(){
  checkBuild();
  fs.mkdirSync(folder,{recursive:true});
  fs.mkdirSync('reports',{recursive:true});
  // Only the local QA page substitutes the platform and the storage adapter.
  const demo=fs.readFileSync(build+'/index.html','utf8')
    .replace('<head>','<head>\n  <base href="../dist/douxian/">')
    .replace('斗仙牌 · 牌局小馆','斗仙牌 · 本机再战演示')
    .replace(/<script data-unit="tap-config\.js">[\s\S]*?<\/script>/,'<script src="../../ops/preview-rematch.js"></script>')
    .replace(/<script data-unit="save\.js">[\s\S]*?<\/script>/,'');
  assert(!demo.includes('data-unit="save.js"')&&!demo.includes('data-unit="tap-config.js"')&&demo.includes('preview-rematch.js'));
  fs.writeFileSync('reports/rematch.html',demo);
  if(!process.argv.includes('--reuse-screenshots'))await capture();
  validate(icon,'icon',1);
  validate('materials/banner.png','header_banner',1);
  validate(folder,'screenshot',images.length);
  const out=path.join(delivery,'游戏截图');
  fs.mkdirSync(out,{recursive:true});
  fs.copyFileSync(zip,path.join(delivery,file));
  fs.copyFileSync(icon,path.join(delivery,'图标.png'));
  fs.copyFileSync('materials/banner.png',path.join(delivery,'商店横幅.png'));
  images.forEach(([stem,title],i)=>fs.copyFileSync(folder+'/'+stem+'.png',path.join(out,'0'+(i+1)+'-'+title+'.png')));
  console.log('Local candidates saved in',delivery);
}
run().catch(e=>{console.error(e);process.exitCode=1});
