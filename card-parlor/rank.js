// XHS boards keep a maximum per period. Only a completed game may be submitted.
(function(){
  'use strict';
  const P=window.ParlorPlatform,cache=new Map(),requests=new Map();
  let denied=false,generation=0;
  function enabled(){
    return !denied&&['submitScore','getRankList','getMyRank'].every(k=>P.supports(k,9510));
  }
  function invalidate(){generation++;cache.clear();requests.clear();}
  async function api(name,args){
    try{return await P.call(name,args);}
    catch(e){
      if(Number(e?.errCode)===1005){
        denied=true;invalidate();
        document.querySelectorAll('[data-rank-entry]').forEach(el=>el.remove());
      }
      throw e;
    }
  }
  async function query(name,args,rev){
    for(const delay of [0,500,1000,2000]){
      if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
      if(rev!==generation||!enabled())throw Error();
      try{return await api(name,args);}
      catch(e){if(Number(e?.errCode)!==2002||delay===2000)throw e;}
    }
  }
  function read(board,period){
    const day=Math.floor((Date.now()+28800000)/86400000);
    const key=board+'-'+period+'-'+day,hit=cache.get(key);
    if(hit&&Date.now()<hit.until)return Promise.resolve(hit);
    if(requests.has(key))return requests.get(key);
    const rev=generation,args={board,period};
    const req=Promise.all([query('getRankList',args,rev),query('getMyRank',args,rev)]).then(([list,mine])=>{
      if(!Array.isArray(list?.data)||!mine?.status||rev!==generation)throw Error();
      const result={rows:list.data,mine,until:Date.now()+45000};
      cache.set(key,result);
      setTimeout(()=>{if(cache.get(key)===result)cache.delete(key);},45000);
      return result;
    });
    requests.set(key,req);
    const clean=()=>{if(requests.get(key)===req)requests.delete(key);};
    req.then(clean,clean);
    return req;
  }
  function scores(history,lane){
    const recent=history.slice(0,5);
    if(!recent.length||!Number.isFinite(recent[0].score))return [];
    const values=[recent[0].score];
    if(lane!=="daily"&&recent.length===5&&recent.every(r=>Number.isFinite(r.score)))values.push(recent.reduce((n,r)=>n+r.score,0)/5);
    return values;
  }
  async function submit(round,history){
    if(!enabled()||round.phase!=='over'||!round.recorded||round.results.length!==4||history[0]?.id!==(round.id??round.seed)||round.sending)return;
    round.sending=true;
    try{
      const H=window.ParlorHeroes,lane=H.mode(round),offset=lane==="daily"?4:lane==="magic"?2:0;
      if(round.day&&round.day!==H.today())throw Error("本局已跨日");
      const values=scores(H.group(history,lane),lane);
      for(let i=0;i<values.length;i++){
        if(round.sent?.[i])continue;
        const result=await api('submitScore',{board:offset+i+1,score:values[i]});
        if(!Number.isFinite(result?.score))throw Error();
        (round.sent||(round.sent=[]))[i]=true;
        invalidate();
      }
    }finally{delete round.sending;}
  }
  window.ParlorRank={enabled,read,scores,submit};
})();
