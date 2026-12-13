(function(){
  'use strict';
  const idsFor=lane=>lane==='magic'?window.DouxianConfig.magicBoards||{}:lane==='daily'?{}:window.DouxianConfig.boards;
  // Local averages keep one decimal. The platform accepts integers only.
  function windows(history,board){
    if(board==='single')return history.slice();
    return history.slice(0,Math.max(0,history.length-4)).map((row,i)=>{
      const five=history.slice(i,i+5);
      return {time:row.time,label:five.filter(x=>x.win).length+' 胜 / 5 局',score:five.reduce((n,x)=>n+x.score,0)/5};
    });
  }
  function enabled(board='single',lane='classic'){
    const ids=idsFor(lane);
    return !!ids[board]&&typeof window.tap?.getLeaderboardManager==='function';
  }
  function call(method,args){
    return window.ParlorPlatform.request((onSuccess,onFailure)=>{
      window.tap.getLeaderboardManager()[method]({...args,callback:{onSuccess,onFailure}});
    });
  }
  function open(board,lane){
    const ids=idsFor(lane);
    if(!enabled(board,lane))return Promise.reject(Error('未配置榜单'));
    return call('openLeaderboard',{leaderboardId:ids[board],collection:'public'});
  }
  async function submit(round,history){
    const lane=round?.party?'magic':round?.day!=null?'daily':'classic';
    const ids=idsFor(lane);
    history=history.filter(x=>(x.lane||'classic')===lane);
    if(!enabled('single',lane)||round?.phase!=='over'||round.results.length!==4||!round.recorded||
       round.sending||round.sent||!history.length||history[0].id!==(round.id??round.seed))return;
    const scores=[{leaderboardId:ids.single,score:history[0].score}];
    if(enabled('average',lane)&&history.length>=5){
      scores.push({leaderboardId:ids.average,score:Math.round(windows(history,'average')[0].score)});
    }
    if(!scores.every(x=>Number.isSafeInteger(x.score)))throw Error('积分异常');
    round.sending=true;
    try{
      const result=await call('submitScores',{scores});
      if(!scores.every(s=>result?.results?.some(r=>r.leaderboardId===s.leaderboardId&&Number.isFinite(r.scoreResult?.rawScore))))throw Error('成绩未确认');
      round.sent=true;
    }finally{delete round.sending;}
  }
  window.ParlorRank={enabled,open,submit,windows};
})();
