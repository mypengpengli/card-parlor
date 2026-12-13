(function (root) {
  'use strict';
  const suits = ['♠', '♥', '♣', '♦'];
  const rank = id => id >= 52 ? id - 36 : Math.floor(id / 4) + 3;
  const pip = id => id >= 52 ? id - 36 : rank(id) === 15 ? 2 : rank(id);
  const face = id => id === 52 ? '小王' : id === 53 ? '大王' : ({11:'J',12:'Q',13:'K',14:'A',15:'2'})[rank(id)] || String(rank(id));
  const sort = cards => cards.slice().sort((a,b) => rank(b)-rank(a) || a-b);
  const sortRealm = cards => cards.slice().sort((a,b) => pip(b)-pip(a) || a-b);
  const copy = x => JSON.parse(JSON.stringify(x));
  function rng(seed) { let t = seed >>> 0; return () => { t += 0x6D2B79F5; let x = Math.imul(t ^ t >>> 15, t | 1); x ^= x + Math.imul(x ^ x >>> 7, x | 61); return ((x ^ x >>> 14) >>> 0) / 4294967296; }; }
  function shuffle(cards, random) { const a=cards.slice(); for(let i=a.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; }
  function deck(jokers=true) { return Array.from({length:jokers?54:52},(_,i)=>i); }
  function groups(cards, getRank=rank) { const m=new Map(); cards.forEach(id=>{const r=getRank(id); if(!m.has(r))m.set(r,[]);m.get(r).push(id);});return [...m.entries()].sort((a,b)=>a[0]-b[0]); }
  function choose(a,n,fn,start=0,b=[]) { if(n===0){fn(b.slice());return;}for(let i=start;i<=a.length-n;i++){b.push(a[i]);choose(a,n-1,fn,i+1,b);b.pop();} }
  // Three realms: published hand-category order; this edition has an explicit local score table.
  const realmNames=['凡界','灵界','仙界'],caps=[2,3,5],realmMultipliers=[1,1,1,1];
  function realmMultiplier(round){return realmMultipliers[Math.max(0,Math.min(realmMultipliers.length-1,round-1))];}
  const realmTypes=[['散牌','同花','顺子','对子','同花顺'],['散牌','对子','同花','顺子','三条','同花顺'],['散牌','对子','两对','三条','顺子','同花','葫芦','四条','同花顺']];
  const realmBases=[[0,20,40,60,90],[0,20,40,60,90,120],[0,20,40,60,80,100,120,140,168]];
  function realmEval(cards,z){
    if(cards.length!==caps[z]||new Set(cards).size!==cards.length||cards.some(x=>x<0||x>=52))return null;
    const g=groups(cards,pip).sort((a,b)=>b[1].length-a[1].length||b[0]-a[0]);const rs=cards.map(pip).sort((a,b)=>b-a);const unique=[...new Set(rs)];const flush=cards.every(c=>c%4===cards[0]%4);
    let high=rs[0],straight=unique.length===cards.length&&unique[0]-unique[unique.length-1]===cards.length-1;
    if(!straight&&unique[0]===14){const low=unique.map(r=>r===14?1:r).sort((a,b)=>b-a);if(low[0]-low[low.length-1]===cards.length-1&&unique.length===cards.length){straight=true;high=low[0];}}
    let cat=0;
    if(z===0)cat=straight&&flush?4:g[0][1].length===2?3:straight?2:flush?1:0;
    if(z===1)cat=straight&&flush?5:g[0][1].length===3?4:straight?3:flush?2:g[0][1].length===2?1:0;
    if(z===2)cat=straight&&flush?8:g[0][1].length===4?7:g[0][1].length===3&&g[1][1].length===2?6:flush?5:straight?4:g[0][1].length===3?3:g[0][1].length===2&&g[1][1].length===2?2:g[0][1].length===2?1:0;
    const order=straight&&(cat===(z===0?2:z===1?3:4)||cat===realmTypes[z].length-1)?[high]:g.map(x=>x[0]);
    return {cat,order,label:realmTypes[z][cat],power:realmBases[z][cat]+order[0],cards:cards.slice()};
  }
  function compareRealm(a,b){if(a.cat!==b.cat)return Math.sign(a.cat-b.cat);for(let i=0;i<Math.max(a.order.length,b.order.length);i++){const d=(a.order[i]||0)-(b.order[i]||0);if(d)return Math.sign(d);}return 0;}
  function newRealm(seed){const d=shuffle(deck(false),rng(seed));return {mode:'realm',seed,round:1,phase:'arrange',hands:[0,1,2,3].map(i=>sortRealm(d.slice(i*8,i*8+8))),stock:d.slice(32),boards:Array.from({length:4},()=>[[],[],[]]),locked:Array.from({length:4},()=>[[],[],[]]),scores:[0,0,0,0],results:[],resets:[null,null,null,null]};}
  function activeZones(s){return s.round===1?2:3;}
  function put(s,p,ids,z){if(s.phase!=='arrange')throw Error('当前不能布阵');if(z<0||z>=activeZones(s))throw Error('仙界从第二轮开放');if(!ids.length)throw Error('先选手牌，再点区域');if(new Set(ids).size!==ids.length||ids.some(x=>!s.hands[p].includes(x)))throw Error('请从手牌中选牌');if(s.boards[p][z].length+ids.length>caps[z])throw Error(realmNames[z]+'放不下这么多牌');s.hands[p]=s.hands[p].filter(x=>!ids.includes(x));s.boards[p][z].push(...ids);}
  function take(s,p,id,z){if(s.phase!=='arrange'||s.locked[p][z].includes(id)||!s.boards[p][z].includes(id))return false;s.boards[p][z]=s.boards[p][z].filter(x=>x!==id);s.hands[p]=sortRealm(s.hands[p].concat(id));return true;}
  function clearBoard(s,p){for(let z=0;z<3;z++)for(const id of s.boards[p][z].slice())take(s,p,id,z);}
  function realmReady(s,p){return s.boards[p].slice(0,activeZones(s)).every((a,z)=>a.length===caps[z]);}
  function realmPlan(hand,locked,round,difficulty=1){
    const nz=round===1?2:3,order=Array.from({length:nz},(_,i)=>nz-1-i);let beam=[{hand:hand.slice(),board:locked.map(x=>x.slice()),value:0}];
    for(const z of order){const next=[];for(const state of beam){const missing=caps[z]-state.board[z].length;if(missing<0)throw Error('区域超出容量');choose(state.hand,missing,ids=>{const board=state.board.map(x=>x.slice());board[z].push(...ids);const e=realmEval(board[z],z);next.push({hand:state.hand.filter(x=>!ids.includes(x)),board,value:state.value+e.power*(z===0?1.05:1)+(round<4?board[z].filter(c=>pip(c)>=11).length*.15:0)});});}next.sort((a,b)=>b.value-a.value);beam=next.slice(0,difficulty===2?12:difficulty===0?1:5);}
    return beam[0]&&beam[0].board;
  }
  function realmHint(s,p,z){
    if(s.phase!=='arrange')throw Error('当前不能提示布阵');if(z<0||z>=activeZones(s))throw Error('仙界从第二轮开放');
    const missing=caps[z]-s.boards[p][z].length;if(missing<=0)return [];
    let best=null,bestEval=null,bestReserve=-Infinity;
    choose(s.hands[p],missing,ids=>{const value=realmEval(s.boards[p][z].concat(ids),z);if(!value)return;const left=s.hands[p].filter(x=>!ids.includes(x)),suits=[0,0,0,0];left.forEach(id=>suits[id%4]++);const reserve=groups(left,pip).reduce((n,x)=>n+x[1].length*x[1].length,0)+suits.reduce((n,x)=>n+x*x,0);const cmp=bestEval?compareRealm(value,bestEval):1;if(cmp>0||cmp===0&&reserve>bestReserve){best=ids.slice();bestEval=value;bestReserve=reserve;}});
    if(!best)throw Error('当前手牌不足');return sortRealm(best);
  }
  function autoArrange(s,p,difficulty=1){clearBoard(s,p);const plan=realmPlan(s.hands[p],s.locked[p],s.round,difficulty);if(!plan)throw Error('手牌不足');for(let z=0;z<activeZones(s);z++)put(s,p,plan[z].filter(x=>!s.locked[p][z].includes(x)),z);}
  function reveal(s){
    if(s.phase!=='arrange'||![0,1,2,3].every(p=>realmReady(s,p)))throw Error('请填满所有开放区域');
    const nz=activeZones(s),multiplier=realmMultiplier(s.round),values=s.boards.map(b=>b.slice(0,nz).map(realmEval));const delta=[0,0,0,0],zoneDeltas=Array.from({length:nz},()=>[0,0,0,0]),sweeps=[0,0,0,0],losses=[0,0,0,0],pairs=[];
    for(let p=0;p<4;p++)for(let q=p+1;q<4;q++){
      const diffs=values[p].map((a,z)=>{const b=values[q][z],cmp=compareRealm(a,b);const d=cmp===0?0:cmp*Math.max(1,Math.abs(a.power-b.power))*multiplier;return s.guard>=0?root.ParlorHeroes.guard(s,p,q,a,b,d,z):d;});let v=0;
      diffs.forEach((d,z)=>{v+=d;zoneDeltas[z][p]+=d;zoneDeltas[z][q]-=d;});
      let sweep=null;if(nz===3&&diffs.every(d=>d>=0)&&diffs.some(d=>d>0))sweep=p;else if(nz===3&&diffs.every(d=>d<=0)&&diffs.some(d=>d<0))sweep=q;
      if(s.block&&s.block.from===sweep&&(s.block.seat===p||s.block.seat===q))sweep=null;
      const bonus=sweep===null?0:Math.abs(v);if(sweep!==null){const loser=sweep===p?q:p;sweeps[sweep]++;losses[loser]++;v+=sweep===p?bonus:-bonus;}
      delta[p]+=v;delta[q]-=v;pairs.push({p,q,diffs,sweep,bonus,total:v});
    }
    s.resets=sweeps.map((n,p)=>n>=2?'得证大道':losses[p]>=2?'隐忍渡劫':null);s.scores=s.scores.map((n,p)=>n+delta[p]);s.results.push({round:s.round,multiplier,boards:copy(s.boards),values,delta,zoneDeltas,pairs,resets:s.resets.slice(),scores:s.scores.slice()});s.phase='result';
  }
  function ascend(s){if(s.phase!=='result')throw Error('尚未结算');if(s.round===4){s.phase='over';return;}
    for(let p=0;p<4;p++){if(s.resets[p]){s.hands[p]=sortRealm(s.hands[p].concat(...s.boards[p]));s.boards[p]=[[],[],[]];}else{s.stock.push(...s.boards[p][2]);s.boards[p]=[[],s.boards[p][0].slice(),s.boards[p][1].slice()];}}
    s.round++;s.locked=copy(s.boards);s.phase='discard';
  }
  function discardRealm(s,choices){
    if(s.phase!=='discard')throw Error('当前不是弃牌阶段');
    for(let p=0;p<4;p++){const ids=choices[p]||[];if(s.resets[p]){if(ids.length)throw Error('重布玩家直接收回场牌，无需弃牌');continue;}if(new Set(ids).size!==ids.length||ids.some(x=>!s.hands[p].includes(x)))throw Error('弃牌无效');s.stock.push(...ids);s.hands[p]=s.hands[p].filter(x=>!ids.includes(x));}
    s.stock=shuffle(s.stock,rng(s.seed+s.round*7919));
    for(let p=0;p<4;p++){if(!s.resets[p])while(s.hands[p].length<8){if(!s.stock.length)throw Error('牌池不足');s.hands[p].push(s.stock.pop());}s.hands[p]=sortRealm(s.hands[p]);}s.phase='arrange';
  }
  function aiDiscard(s,p){if(s.resets[p])return [];const g=groups(s.hands[p],pip);return [].concat(...g.filter(([r,c])=>r<10&&c.length===1).map(x=>x[1]));}
  const API={rank,pip,face,suits,sort,sortRealm,copy,rng,shuffle,deck,groups,realmNames,caps,realmMultipliers,realmMultiplier,realmTypes,realmBases,realmEval,compareRealm,newRealm,activeZones,put,take,clearBoard,realmReady,realmPlan,realmHint,autoArrange,reveal,ascend,discardRealm,aiDiscard};
  root.Parlor=API;if(typeof module!=='undefined')module.exports=API;
})(typeof window!=='undefined'?window:globalThis);
