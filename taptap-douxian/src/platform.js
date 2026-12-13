(function(){
  'use strict';
  const cfg=window.DouxianConfig;
  const supports=method=>typeof window.tap?.[method]==='function';
  let lastVibration=0, db=null;
  function haptic(type='light'){
    if(document.hidden||Date.now()-lastVibration<160)return;
    lastVibration=Date.now();
    try{
      if(supports('vibrateShort'))window.tap.vibrateShort({type,fail(){}});
      else if(navigator.vibrate)navigator.vibrate(type==='heavy'?22:type==='medium'?15:9);
    }catch{}
  }

  function request(start,ms=8000){
    return new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('TapTap 请求超时')),ms);
      const complete=fn=>value=>{clearTimeout(timer);fn(value);};
      try{start(complete(resolve),complete(reject));}catch(e){complete(reject)(e);}
    });
  }
  const canShare=()=>!!cfg.shareTemplate&&supports('showShareboard');
  const share=()=>request((success,fail)=>window.tap.showShareboard({templateId:cfg.shareTemplate,success,fail}));
  const hasAnalytics=()=>cfg.analytics&&supports('getTapDBDataAnalysisManager');
  async function track(eventName,properties,consented){
    if(!consented||!hasAnalytics())return;
    try{
      if(!db)db=request((success,fail)=>{
        const client=window.tap.getTapDBDataAnalysisManager();
        client.initialize({gameVersion:cfg.version,success:()=>success(client),fail});
      });
      const client=await db;
      client.logEvent({eventName,properties,success(){},fail(){}});
    }catch{db=null;}
  }

  // Only a full close from this offer's playback can grant a rematch ticket.
  let offer=null;
  function dispose(entry){
    if(offer===entry)offer=null;
    for(const [method,fn] of [['offLoad',entry.loaded],['offError',entry.fail],['offClose',entry.close]]){
      try{entry.ad[method]?.(fn);}catch{}
    }
  }
  function prepareAd(){
    if(!cfg.ads||!supports('createRewardedVideoAd')||document.hidden)return Promise.resolve(false);
    if(offer)return offer.ready;
    let ad;
    try{ad=window.tap.createRewardedVideoAd({orientation:'landscape'});}catch{}
    if(!ad||!['onLoad','onError','onClose','show'].every(k=>typeof ad[k]==='function'))return Promise.resolve(false);
    const entry=offer={ad,state:'loading'};
    entry.ready=new Promise(resolve=>{
      const timeout=setTimeout(()=>entry.fail(),12000);
      entry.loaded=()=>{
        if(offer!==entry||entry.state!=='loading')return;
        clearTimeout(timeout);entry.state='ready';resolve(true);
      };
      entry.fail=()=>{
        if(offer!==entry)return;
        clearTimeout(timeout);dispose(entry);resolve(false);entry.finish?.('failed');
      };
      entry.close=result=>{
        if(offer!==entry||entry.state!=='playing')return;
        dispose(entry);entry.finish(result?.isEnded===true?'complete':'early');
      };
      try{
        ad.onError(entry.fail);ad.onClose(entry.close);ad.onLoad(entry.loaded);
        if(entry.state==='loading'&&typeof ad.load==='function'){
          const task=ad.load();
          if(task?.then)task.then(entry.loaded,()=>{if(entry.state==='loading')entry.fail();});
        }
      }catch{entry.fail();}
    });
    return entry.ready;
  }
  function showAd(){
    const entry=offer;
    if(entry?.state!=='ready'||document.hidden)return Promise.resolve('failed');
    entry.state='playing';
    return new Promise(resolve=>{
      const timer=setTimeout(entry.fail,150000);
      entry.finish=status=>{clearTimeout(timer);resolve(status);};
      try{Promise.resolve(entry.ad.show()).catch(entry.fail);}catch{entry.fail();}
    });
  }
  window.ParlorPlatform={haptic,request,canShare,share,hasAnalytics,track,prepareAd,showAd};
})();
