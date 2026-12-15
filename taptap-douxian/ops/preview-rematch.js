// Offline QA fixture for reports/rematch.html only. No account, ad network, score API or shared storage.
(function(){
  'use strict';
  if(location.protocol!=='file:'&&location.hostname!=='127.0.0.1')throw Error('Local preview only');
  window.DouxianConfig={version:'demo',ads:true,analytics:false,boards:{},shareTemplate:''};
  window.ParlorSave={
    load(){
      if(location.hash==='#roles')return {v:1,introMs:60000,history:[{mode:'realm',id:0,score:0,win:false,time:Date.now(),label:'演示局'}],active:null,prefs:{favorite:3},sessionDifficulty:1};
      const E=window.Parlor,active=E.newRealm(25);
      active.id=1;
      for(let round=1;round<=4;round++){
        for(let p=0;p<4;p++)E.autoArrange(active,p,1);
        E.reveal(active);
        if(round!==4){
          E.ascend(active);
          E.discardRealm(active,[[],...[1,2,3].map(p=>E.aiDiscard(active,p))]);
        }
      }
      return {v:1,introMs:60000,history:[],active,prefs:{sound:false,voice:false},sessionDifficulty:1};
    },
    save:()=>true,notice:()=>'',onStatus(){}
  };
  const flag=document.createElement('div');
  flag.textContent='本机演示 · 模拟广告 · 刷新重置';
  flag.style.cssText='position:fixed;top:0;right:0;padding:4px 12px;z-index:999;background:#071c31e8;color:#f4d296;font:13px/1.45 sans-serif;pointer-events:none;border-bottom-left-radius:7px';
  document.body.append(flag);
  window.tap={createRewardedVideoAd(){
    let close;
    return {onClose(fn){close=fn},onLoad(){},onError(){},load(){return Promise.resolve()},show(){
      const dialog=document.createElement('dialog');
      dialog.style.cssText='margin:auto;background:#10283d;color:#f4e6c8;border:1px solid #d9b675;border-radius:14px;padding:26px;max-width:min(92vw,480px);box-shadow:0 0 0 100vmax #020c1bd9;text-align:center';
      dialog.innerHTML='<h2 style="font-size:24px;color:#ffe3a5">激励视频演示</h2><p style="margin:16px 0 22px;color:#d3e7ef;line-height:1.7">这里模拟激励视频的两种结果。<br>体验数据只在当前页面保留，成绩只进演示榜。</p><div class="btnrow"><button class="secondary" value="early">模拟中途关闭</button><button class="primary" value="complete">模拟完整看完</button></div>';
      dialog.addEventListener('click',e=>{if(e.target.value)dialog.close(e.target.value)});
      dialog.addEventListener('close',()=>{dialog.remove();close({isEnded:dialog.returnValue==='complete'})},{once:true});
      document.body.append(dialog);dialog.showModal();
    }};
  }};
  window.addEventListener('DOMContentLoaded',()=>{
    if(location.hash==='#roles'){document.querySelector('[data-action=hero-hall]').click();return;}
    document.querySelector('[data-action=resume]').click();
    document.querySelector('[data-action=next-round]').click();
  });
})();
