(function(){
  'use strict';
  // Separate origin-local key. No account identifiers or cross-platform import.
  const key='douxian.taptap.v1';
  let writable=false,notice='',listener;
  function message(text){
    if(text!==notice){notice=text;listener?.(text);}
  }
  function validate(game){
    if(!game)return;
    if(game.mode!=='realm'||!['arrange','discard','result'].includes(game.phase)||
       !Number.isInteger(game.round)||game.round<1||game.round>4||
       !Array.isArray(game.results)||game.results.length!==game.round-(game.phase==='result'?0:1)||
       ![game.hands,game.boards,game.locked,game.scores,game.resets].every(x=>Array.isArray(x)&&x.length===4)||
       !game.scores.every(Number.isFinite)||!game.hands.every(Array.isArray)||
       ![...game.boards,...game.locked].every(b=>Array.isArray(b)&&b.length===3&&b.every(Array.isArray)))throw Error();
    const cards=[].concat(...game.hands,...[].concat(...game.boards),game.stock);
    if(cards.length!==52||new Set(cards).size!==52||cards.some(id=>!Number.isInteger(id)||id<0||id>=52))throw Error();
  }
  function validTickets(items){
    const seen=new Set();
    return (Array.isArray(items)?items:[]).filter(t=>{
      if(!Number.isSafeInteger(t?.source)||t.source<0||seen.has(t.source)||
         !Number.isInteger(t.seed)||t.seed<0||t.seed>0xffffffff||
         ![0,1,2].includes(t.difficulty)||!Number.isSafeInteger(t.score)||
         !Number.isFinite(new Date(t.time).getTime()))return false;
      seen.add(t.source);
      return true;
    });
  }
  function load(){
    let raw;
    try{
      raw=localStorage.getItem(key);
      const save=raw===null?null:JSON.parse(raw);
      if(raw!==null){
        if(save?.v!==1||!Array.isArray(save.history)||!save.history.every(x=>Number.isFinite(x?.score)))throw Error();
        validate(save.active);
        save.tickets=validTickets(save.tickets);
      }
      writable=true;return save;
    }catch{
      writable=false;
      message(raw?'存档读取失败，已保护原进度，本次仅在页面保留':'当前无法使用本机存储，本次仅在页面保留');
      return null;
    }
  }
  function save(state){
    if(!writable)return false;
    try{localStorage.setItem(key,JSON.stringify(state));message('');return true;}
    catch{message('进度尚未保存，下次操作会重试');return false;}
  }
  window.ParlorSave={load,save,notice:()=>notice,onStatus(fn){listener=fn;}};
})();
