/* Read-only post-game simulations. Never call a live deal's reveal path with
   simulated hands. Only compact, completed rounds are kept for review. */
(function(root){
  'use strict';
  function snapshot(game){
    return game.results.map((r,i)=>{
      const prev=game.results[i-1];
      const locked=r.lockedCards||(prev&&!prev.resets?.[0]?prev.boards[0][0].concat(prev.boards[0][1]):[]);
      return {round:r.round,guard:r.guard,boards:r.boards,score:r.delta[0],locked,
        reserve:r.reserve||(i===game.results.length-1&&game.round===r.round?game.hands[0]:[])};
    });
  }
  function create(E,snap){
    const {boards,round,locked,reserve}=snap;
    const count=round===1?2:3;
    const original=boards[0].slice(0,count).map(row=>row.slice());
    if(reserve.length)original.push(reserve.slice());
    const all=[].concat(...original);
    if(new Set(all).size!==all.length||all.some(c=>!Number.isInteger(c)||c<0||c>=52))throw Error('这轮的牌阵记录不完整');
    function settle(rows){
      const copy={round,guard:snap.guard,phase:'arrange',boards:[rows.slice(0,count),...boards.slice(1)],results:[],scores:[0,0,0,0]};
      E.reveal(copy);
      const r=copy.results[0];
      const net=r.zoneDeltas.map(v=>v[0]);
      const bonus=r.delta[0]-net.reduce((a,b)=>a+b,0);
      return {values:r.values[0],net,bonus,total:r.delta[0],reset:r.resets[0]};
    }
    const base=settle(original);
    if(base.total!==snap.score)throw Error('旧版计分与本版不同，本轮无法试算');
    const names=E.realmNames.slice(0,count).concat('手牌');
    let rows,trial,pick,last,note;
    function reset(){
      rows=original.map(row=>row.slice());trial=base;pick=null;last=[];note='各选一张不同区域的牌，看看换位后的得分';
    }
    function exchange(a,b){
      const x=rows[a.z][a.i],y=rows[b.z][b.i];
      rows[a.z][a.i]=y;rows[b.z][b.i]=x;
    }
    function movable(a){return rows[a.z]?.[a.i]!=null&&!locked.includes(rows[a.z][a.i]);}
    function tag(a){const id=rows[a.z][a.i];return names[a.z]+' '+E.suits[id%4]+E.face(id);}
    function swap(a,b){
      if(a.z===b.z||!movable(a)||!movable(b))return;
      note=tag(a)+'  ↔  '+tag(b);
      exchange(a,b);pick=null;last=[a,b];trial=settle(rows);
    }
    function select(z,i){
      const at={z,i};
      if(!movable(at))return;
      if(pick&&z!==pick.z){swap(pick,at);return;}
      pick=pick&&pick.i===i&&pick.z===z?null:at;
      note=pick?'已选 '+tag(pick)+'，再选另一区的一张牌':'各选一张不同区域的牌，看看换位后的得分';
      last=[];
    }
    function suggest(){
      let best=trial.total,pair=null;
      const slots=[];
      rows.forEach((row,z)=>row.forEach((_,i)=>{if(movable({z,i}))slots.push({z,i});}));
      for(let i=0;i<slots.length;i++)for(let j=i+1;j<slots.length;j++){
        const a=slots[i],b=slots[j];if(a.z===b.z)continue;
        exchange(a,b);const score=settle(rows).total;exchange(a,b);
        if(score>best){best=score;pair=[a,b];}
      }
      if(pair)swap(...pair);
      else{pick=null;last=[];note='当前排法只换一对牌，已无法再提分';}
    }
    reset();
    return {select,suggest,reset,view:()=>({base,rows,trial,names,locked,pick,last,note})};
  }
  root.ParlorStudy={snapshot,create};
})(typeof window==='undefined'?module.exports:window);
