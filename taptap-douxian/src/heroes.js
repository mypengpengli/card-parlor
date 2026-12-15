(function(root){
  'use strict';
  const E=root.Parlor;
  const characters=[
    ['阿岚','灵风使','偷天换日','指定一张手牌，直接换取牌堆顶的一张牌。','风',1],
    ['老陆','镇山真人','金刚护体','自动挡下首次输给「同花」的分差，同时截断对方这次全胜。','盾',0],
    ['青禾','青莲仙子','花开并蒂','多摸一张，看过再决定是否用它替换手牌。','莲',1],
    ['玄月','司时仙君','时光回溯','本轮亮牌后可撤回本轮得分，保留对手牌阵，重新布阵一次。','月',0],
    ['灵狐','九尾灵君','狐仙赐福','多摸两张，可保留其中一至两张，换回等量手牌。','狐',2],
    ['奕星','天机道人','洞察天机','先看牌堆顶三张，任选一张换入手中，其余留在原位。','星',3]
  ].map(([name,title,skill,desc,sign,n],id)=>({id,name,title,skill,desc,sign,n}));
  function today(ms=Date.now()){return Math.floor((ms+28800000)/86400000);}
  function dailySeed(day){return Math.imul(day,0x9e3779b1)>>>0;}
  const valid=id=>Number.isInteger(id)&&id>=0&&id<6;
  function mode(g){return g?.party?'magic':g?.day!=null?'daily':'classic';}
  function group(history,which,day=today()){
    return history.filter(x=>(x.lane||'classic')===which&&(which!=='daily'||x.day===day));
  }
  function unlock(id,prefs,social,now=Date.now()){
    if(!valid(id))return '';
    if(id<3)return '常驻';
    const n=prefs.journey||{};
    if(social&&[n.wins>=3,n.games>=10,n.runs>=5][id-3])return '已修成';
    const remaining=Number(n.rent?.[id]||0)-now;
    if(remaining>0){
      const minutes=Math.ceil(remaining/60000);
      return '剩 '+Math.floor(minutes/60)+':'+String(minutes%60).padStart(2,'0');
    }
    return social&&id===3+today(now)%3?'今日限免':'';
  }
  function earn(g,prefs,win){
    const n=prefs.journey||(prefs.journey={});
    n.games=(n.games||0)+1;n.wins=(n.wins||0)+Number(win);
    n.runs=(n.runs||0)+g.results.reduce((count,r)=>count+r.values[0].filter(x=>x.label==='同花顺').length,0);
    if(g.party){
      const id=g.party[0],f=n.mastery||(n.mastery={});
      f[id]=(f[id]||0)+1;
    }
  }
  function init(g,id){
    if(!valid(id))return;
    g.party=[id,...E.shuffle([0,1,2,3,4,5].filter(i=>i!==id),E.rng(g.seed^0x61c82a)).slice(0,3)];
    g.spent=[0,0,0,0];g.casts=[];
  }
  function log(g,p,amount=0){
    if(g.spent[p])throw Error('本局已经施展过了');
    g.spent[p]=g.round;g.casts.push({seat:p,round:g.round,amount});
  }
  function choices(g,p=0){
    if(!g?.party||g.spent[p]||!(g.phase==='discard'&&!g.resets[p]||g.phase==='arrange'&&g.round===1))return [];
    const n=characters[g.party[p]].n;
    return n&&g.stock.length>=n&&g.hands[p].length?g.stock.slice(-n).reverse():[];
  }
  function swap(g,p,give,get){
    const top=choices(g,p),hand=g.hands[p],id=g.party[p];
    if(!top.length||give.length!==get.length||get.length>(id===4?2:1)||
      (id===0&&!give.length)||give.some(i=>!hand.includes(i))||get.some(i=>!top.includes(i))||
      new Set([...give,...get]).size!==give.length*2)throw Error('请选择相同数量的手牌和候选牌');
    const next=g.stock.filter(i=>!get.includes(i));
    g.stock=g.phase==='discard'?next.concat(give):give.concat(next);
    g.hands[p]=E.sortRealm(hand.filter(i=>!give.includes(i)).concat(get));
    log(g,p,get.length);
    if(p===0){delete g.undo;delete g.looking;}
  }
  function power(plan){return plan.reduce((s,row,z)=>s+(E.realmEval(row,z)?.power||0),0);}
  function rivals(g,difficulty){
    if(!g.party||g.round!==1)return;
    // Each opponent can evaluate only its own hand and the cards its skill reveals.
    for(let p=1;p<4;p++){
      const top=choices(g,p);if(!top.length)continue;
      const id=g.party[p],hand=g.hands[p];
      const plan=cards=>E.realmPlan(cards,g.locked[p],1,difficulty);
      const before=plan(hand),v=power(before);
      const spare=hand.filter(c=>![].concat(...before).includes(c)).reverse();
      if(id===0){swap(g,p,spare.slice(0,1),top);continue;}
      let best={score:v,give:[],get:[]};
      const picks=top.map(c=>[c]);if(id===4)picks.push(top);
      for(const get of picks){
        const give=spare.slice(0,get.length);
        const score=power(plan(hand.filter(c=>!give.includes(c)).concat(get)));
        if(score>=best.score)best={score,give,get};
      }
      swap(g,p,best.give,best.get);
    }
  }
  function settle(g){
    const guard=g.party.indexOf(1);
    g.guard=guard>=0&&!g.spent[guard]?guard:-1;
    delete g.block;
    E.reveal(g);
    const r=g.results[g.results.length-1];
    r.guard=g.guard;
    if(g.block){r.block=g.block;log(g,g.guard,g.block.amount);}
    delete g.guard;delete g.block;
    return r;
  }
  function undoResult(g){
    const r=g.results.pop();
    g.scores=g.scores.map((n,p)=>n-r.delta[p]);
    const last=g.results[g.results.length-1];
    g.resets=last?last.resets.slice():[null,null,null,null];
    if(r.block){g.spent[r.guard]=0;g.casts=g.casts.filter(x=>x.seat!==r.guard||x.round!==g.round);}
    g.phase='arrange';
  }
  function canRewind(g){
    return g?.party?.[0]===3&&!g.spent[0]&&g.phase==='result';
  }
  function rewind(g){
    if(!canRewind(g))throw Error('请在本轮亮牌后使用');
    undoResult(g);log(g,0);E.clearBoard(g,0);g.replayRound=g.round;delete g.undo;
    delete g.presentationStep;delete g.presentationFraction;delete g.presentationPaused;
  }
  function commit(g,difficulty){
    if(g.looking)throw Error('请先完成施法选牌');
    if(g.replayRound!==g.round){
      rivals(g,difficulty);
      for(let p=1;p<4;p++)E.autoArrange(g,p,difficulty);
    }
    if(!g.party){E.reveal(g);return;}
    const result=settle(g);
    const p=g.party.indexOf(3);
    if(p<=0||g.spent[p]||result.delta[p]>=0)return;
    // The AI rewind follows the same visible-board constraint, and tries one legal swap.
    let improved=null,best=result.delta[p];
    const slots=[];
    g.boards[p].forEach((row,z)=>row.forEach((id,i)=>{if(!g.locked[p][z].includes(id))slots.push([z,i]);}));
    for(let i=0;i<slots.length;i++)for(let j=i+1;j<slots.length;j++){
      const [a,x]=slots[i],[b,y]=slots[j];if(a===b)continue;
      const boards=E.copy(g.boards),row=boards[p];
      [row[a][x],row[b][y]]=[row[b][y],row[a][x]];
      const trial={boards,phase:'arrange',round:g.round,results:[],scores:[0,0,0,0],guard:result.guard};
      E.reveal(trial);
      if(trial.scores[p]>best){best=trial.scores[p];improved=boards;}
    }
    if(improved){undoResult(g);log(g,p);g.boards=improved;settle(g);}
  }
  function guard(s,p,q,a,b,d,z){
    if(s.guard==null||s.guard<0||s.block||d===0)return d;
    const hit=d>0?q:p;
    if(hit!==s.guard||(d>0?a:b).label!=='同花')return d;
    s.block={seat:hit,from:d>0?p:q,z,amount:Math.abs(d)};
    return 0;
  }
  const api={characters,today,dailySeed,valid,mode,group,unlock,earn,init,choices,swap,canRewind,rewind,commit,guard};
  root.ParlorHeroes=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
