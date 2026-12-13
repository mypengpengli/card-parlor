'use strict';
// No credentials are kept in the project. Use official CLI login storage.
const cp=require('node:child_process'),path=require('node:path'),fs=require('node:fs');
const {createHash}=require('node:crypto');
const {version}=require('../package.json');
process.chdir(path.resolve(__dirname,'..'));
const args=process.argv.slice(2);
if(args.length===1&&args[0]==='draft-qr')args.push(process.env.TAPTAP_DEV_ID,process.env.TAPTAP_APP_ID,'--open');
const [action='help',dev,app,extra]=args;
const {execute,win}=require('./cli.cjs');
function login(){
  const auth=execute(['auth','status','--offline','--json']);
  if(!auth.hasAccessToken||auth.accessTokenExpired){
    const r=execute(['auth','login','--no-wait','--json']);
    const uri=new URL(r.verification_url);
    if(uri.origin!=='https://accounts.taptap.cn')throw Error('请检查当前 TapTap CLI 的服务地址');
    console.log('请在 TapTap 页面确认本机登录。无需复制验证码。');
    console.log(r.verification_url);
    if(win)cp.spawnSync('rundll32.exe',['url.dll,FileProtocolHandler',r.verification_url],{windowsHide:true});
    const deadline=r.hint?.match(/--expires-at-unix (\d+)/)?.[1];
    const every=r.hint?.match(/--interval-seconds (\d+)/)?.[1];
    const args=['auth','login','--device-code',r.device_code,'--json'];
    if(deadline)args.push('--expires-at-unix',deadline);
    if(every)args.push('--interval-seconds',every);
    execute(args);
  }
  console.log('TapTap 已登录');
  execute(['developer','+list'],true);
}
function id(s){if(!/^[1-9]\d*$/.test(s||''))throw Error('请使用 CLI 返回的实际数字 ID');return s;}
const scope=()=>['--dev-id',id(dev),'--app-id',id(app)];
const call=(command,...args)=>execute([...command.split(' '),...scope(),...args]);
const show=(command,...args)=>execute([...command.split(' '),...scope(),...args],true);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const json=data=>['--data',JSON.stringify(data)];
function verifyTarget(){
  const pk=call('package-management get-available-package-types');
  if(!pk?.declared_package_types?.includes('h5')||!pk.available_package_types?.includes('h5'))throw Error('当前游戏没有可用的 H5 包体通道');
  const state=call('app analyze-status');
  const info=call('app get-mini-app-info');
  if(state?.is_level===true||info?.is_level!==false)throw Error('请核实当前游戏是否为普通 H5 游戏');
  if(info?.package_type!=='h5'||String(info.app_id)!==app||String(info.developer_id)!==dev||info.title!=='斗仙牌')throw Error('目标游戏或标题与本项目不一致，请核查');
  return info;
}
function verifyAd(){
  const ad=call('game-service ad-config get');
  if(ad.status!=='active'||ad.risk_blocked||ad.screen_orientation!==0||!ad.selected_space_id){
    console.log('广告配置',ad.status,ad.status_reason||'',ad.activation_url||'');
    throw Error('未确认本游戏横屏激励广告已开通，保留无广告构建');
  }
}
function previewUpload(write){
  verifyTarget();
  const file='dist/douxian-taptap-v'+version+'.zip';
  const sha=hash(fs.readFileSync(file));
  if(!fs.readFileSync(file+'.sha256','utf8').startsWith(sha+' '))throw Error('包校验失败，请重新运行 npm run check');
  const {unzipSync}=require('fflate');
  const zip=unzipSync(fs.readFileSync(file));
  require('./payload.cjs').verifyPayload(zip);
  if(/ads:\s*true/.test(fs.readFileSync('src/tap-config.js','utf8')))verifyAd();
  const key='dx-'+hash(dev+'/'+app+'/'+sha).slice(0,36);
  const args=['upload-h5-package',file,...scope(),'--screen-orientation','0','--idempotency-key',key,'--json'];
  if(!write){
    execute([...args,'--dry-run'],true);
    console.log('仅预览。确认上传此包时使用校验码',sha.slice(0,12));return;
  }
  if(extra!==sha.slice(0,12))throw Error('请核对本次上传预览中的校验码');
  execute([...args,'--yes'],true);
  show('package-management list-h5-packages');
}
function run(){
  switch(action){
    case 'login':return login();
    case 'status':return execute(['auth','status'],true);
    case 'games':return execute(['app','+list','--dev-id',id(dev),'--kw','斗仙牌'],true);
    case 'create-preview':case 'create':{
      const body={title:'斗仙牌',category:'card',developer_role:'developer',package_type:'h5',is_level:false};
      const args=['app','create','--dev-id',id(dev),...json(body),'--idempotency-key','dx-h5-'+dev+'-v1'];
      if(action==='create'&&app!=='CONFIRM-DRAFT')throw Error('请确认标题、类型、身份与厂商');
      return execute([...args,action==='create'?'--yes':'--dry-run'],true);
    }
    case 'inspect':
      console.log(verifyTarget());
      show('qualification get-assessment');
      show('package-management list-h5-packages');
      return;
    case 'services':
      verifyTarget();show('game-service ad-config get');show('game-service leaderboard list');show('game-service share-template list');return;
    case 'enable-ads':{
      verifyTarget();verifyAd();
      const cfg='src/tap-config.js';
      fs.writeFileSync(cfg,fs.readFileSync(cfg,'utf8').replace('ads: false','ads: true'));
      console.log('已在本地启用激励视频，请重新构建、扫码验证。');return;
    }
    case 'preview':return previewUpload(false);
    case 'upload':return previewUpload(true);
    case 'packages':return show('package-management list-h5-packages');
    case 'draft-qr':case 'qr':{
      let target=extra;
      if(action==='draft-qr'){
        const draft=verifyTarget().draft_version;
        const slot=call('app list-packages').package_slots?.main?.expected;
        if(!draft?.miniapp_version_id||slot?.kind!=='h5'||String(draft.miniapp_version_id)!==String(slot.h5_version_id)){
          throw Error('草稿与主包版本不一致，请核对 TapTap 后台');
        }
        target=String(draft.miniapp_version_id);
      }
      const packageId=Number(id(target));
      if(!Number.isSafeInteger(packageId))throw Error('无效的版本 ID');
      const list=call('package-management list-h5-packages').list;
      if(!list.some(p=>String(p.package_id)===target&&p.screen_orientation===0))throw Error('当前列表中没有该横屏版本，请核实 ID');
      fs.mkdirSync('.local',{recursive:true});
      const output='.local/test-'+app+'-'+target+'.png';
      show('test-qr-code',...json({package_id:packageId}),'-o',output,'--force');
      if(!fs.readFileSync(output).subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))throw Error('二维码文件格式有误');
      console.log('TapTap 自测包 '+target+' · '+path.resolve(output));
      if(action==='draft-qr'&&extra==='--open'&&win)cp.spawnSync('rundll32.exe',['url.dll,FileProtocolHandler',path.resolve(output)],{windowsHide:true});
      return;
    }
    case 'readiness':return show('app +readiness','--with-precheck','--release-schedule',JSON.stringify({kind:'manual'}),'--json');
    case 'stats':return show('dashboard-stats get-store-overview');
    case 'versions':return show('app list-versions');
    case 'help':
      console.log('npm run tap -- login | status | games DEV | create-preview DEV');
      console.log('npm run tap -- inspect|services|preview|packages|readiness|stats|versions|draft-qr DEV APP');
      console.log('npm run tap -- qr DEV APP PACKAGE');return;
    default:throw Error('请运行 npm run tap -- help');
  }
}
try{run();}catch(e){console.error(e.message);process.exitCode=1;}
