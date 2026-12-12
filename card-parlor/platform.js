(function(){
  'use strict';
  var version=0,lastHaptic=0,pending=false;
  function api(){return window.xhs&&window.xhs.miniTool;}
  function supports(name,min){var m=api();return !!(version>=min&&m&&typeof m[name]==='function');}
  function call(name,options){var m=api();return new Promise(function(resolve,reject){var timer=setTimeout(function(){reject({errMsg:'操作暂未完成，请稍后再试'});},6000);try{Promise.resolve(options===undefined?m[name]():m[name](options)).then(function(r){clearTimeout(timer);resolve(r);},function(e){clearTimeout(timer);reject(e);});}catch(e){clearTimeout(timer);reject(e);}});}
  function haptic(type){if(!supports('vibrateShort',9500)||document.hidden||Date.now()-lastHaptic<160)return;lastHaptic=Date.now();call('vibrateShort',{type:type||'light'}).catch(function(){});}
  async function init(){var x=window.xhs,launch=x&&x.launchOptions;try{if(!(launch?.miniToolEnv?.buildVersion)&&api()&&typeof api().getLaunchOptions==='function')launch=await call('getLaunchOptions');}catch(e){}version=Math.floor(Number(launch&&launch.miniToolEnv&&launch.miniToolEnv.buildVersion)/1000)||0;window.dispatchEvent(new Event('parlor-platform-ready'));}
  async function perform(name,options){if(pending)throw {errMsg:'请先完成当前操作'};pending=true;try{return await call(name,options);}finally{pending=false;}}
  // Release setting verified by the owner for this mini tool. Recheck on republication.
  const release={rewardEnabled:true};
  function canReward(){return release.rewardEnabled&&supports('rewardAuthor',9533);}
  async function reward(){
    if(!canReward())return;
    const r=await api().rewardAuthor();
    if(r?.errMsg!=='rewardAuthor:ok')throw r;
  }
  window.ParlorPlatform={canReward,reward,supports:supports,call:call,perform:perform,haptic:haptic,version:function(){return version;}};
  window.ParlorPlatform.ready=init();
})();
