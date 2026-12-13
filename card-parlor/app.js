(async function () {
  'use strict';
  const E=window.Parlor,app=document.getElementById('app'),overlay=document.getElementById('overlay');
  const Jade=window.ParlorJade;
  Jade.watch(app,overlay);
  const people=['你','阿岚','老陆','青禾'],difficultyNames=['轻松','标准','高手'];
  const store=window.ParlorSave,saved=await store.load();
  store.onStatus(message=>{
    const notice=app.querySelector('.save-note');if(notice)notice.textContent=message;
    if(message)toast(message);
  });
  const prefs=Object.assign({sound:true,voice:true,haptics:true,spells:true,motion:!window.matchMedia('(prefers-reduced-motion: reduce)').matches,speed:1,difficulty:1},saved&&saved.prefs||{});
  const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');if(reducedMotion.matches)prefs.motion=false;
  let history=Array.isArray(saved&&saved.history)?saved.history.filter(x=>x?.mode==="realm").slice(0,60):[],active=saved&&saved.active||null,sessionDifficulty=saved&&Number.isInteger(saved.sessionDifficulty)?saved.sessionDifficulty:prefs.difficulty;
  let view='lobby',selected=new Set(),realmSuggestedZone=null,timer=null,modalKind='',introMode='',revealCount=3,toastTimer,fxTimer,gesture=null,busy=false,flights=[];
  if(active&&(active.mode!=='realm'||!Array.isArray(active.hands)))active=null;
  if(active&&active.phase==='over')active=null;
  if(active&&active.mode==='realm')active.results.forEach(r=>{if(!r.multiplier)r.multiplier=1;});
  let left=25,auto=false,clockTimer=null,lastTick=0,endingVoice=null;
  let ddHistory=(saved?.ddHistory||saved?.history||[]).filter(x=>x?.mode==='dd').slice(0,60);
  let ddSlot=saved?.dd|| (saved?.active?.mode==='dd'?saved.active:null),realmSlot=null;
  if(ddSlot&&(ddSlot.phase==='over'||ddSlot.mode!=='dd'||ddSlot.hands?.length!==3))ddSlot=null;
  function persist(){
    const dd=active?.mode==='dd';
    if(dd)ddSlot=active;
    return store.save({v:1,prefs,history,active:dd?realmSlot.game:active,
      sessionDifficulty:dd?realmSlot.difficulty:sessionDifficulty,dd:ddSlot,ddHistory});

  }
  function openDD(resume){
    stopTimers();
    if(active?.mode!=='dd')realmSlot={game:active,difficulty:sessionDifficulty};
    active=resume?ddSlot:E.newDD(Date.now()>>>0);
    if(!resume)active.difficulty=prefs.difficulty;
    sessionDifficulty=active.difficulty??prefs.difficulty;
    left=25;auto=false;endingVoice=null;selected.clear();realmSuggestedZone=null;
    view='game';overlay.innerHTML='';modalKind='';persist();render();if(!resume)sound('deal');
  }
  function goHome(keep){
    stopTimers();ParlorVoice.stop();ParlorSound.stop();hideToast();
    if(active?.mode==='dd'){
      ddSlot=keep?active:null;
      active=realmSlot.game;sessionDifficulty=realmSlot.difficulty;realmSlot=null;
    }else if(!keep)active=null;
    selected.clear();realmSuggestedZone=null;auto=false;view='lobby';persist();closeModal();render();
  }
  function ddIntro(){
    introMode='dd';
    const choices=difficultyNames.map((n,i)=>button('difficulty',n,prefs.difficulty===i?'active':'',false,'data-value="'+i+'"')).join('');
    modal('经典斗地主','<p>三人一桌 · 叫抢地主 · 加倍对局</p><div class="difficulty">'+choices+'</div><p>单独保存进度和战绩，不计入斗仙排行榜。</p>'+
      (ddSlot?button('resume-dd','继续上局','primary wide'):'')+
      button('start',ddSlot?'另开一局，替换上次斗地主进度':'入座开局',ddSlot?'secondary wide':'primary wide',false,'style="margin-top:12px"')+
      button('intro-help','查看玩法','ghost wide'),'intro');
  }
  function ddFinish(quiet){
    const s=active,win=(s.winner===s.landlord)===(s.landlord===0);
    if(!s.recorded){
      ddHistory.unshift({mode:'dd',id:s.seed,time:Date.now(),difficulty:sessionDifficulty,score:s.scores[0],win,label:win?'胜局':'惜败'});
      ddHistory=ddHistory.slice(0,60);s.recorded=true;persist();
    }
    const rows=s.scores.map((score,p)=>'<div class="result-detail"><span>'+people[p]+' · '+ddRole(s,p)+'</span><b>'+signed(score)+'</b></div>').join('');
    modal('斗地主结算','<div class="victory"><h2>'+(win?'这局赢了':'再接再厉')+'</h2><div class="result-number">'+signed(s.scores[0])+'</div></div>'+
      '<p>叫抢 ×'+s.bidFactor+' · 炸弹 ×'+2**s.bombs+' · 春天 ×'+(s.spring?2:1)+'</p>'+rows+
      '<div class="btnrow">'+button('finish-home','回小馆','secondary')+button('again','再来一局','primary')+'</div>'+
      button('final-review','查看剩余手牌','ghost wide'),'finish');
    if(quiet)return;
    sound(win?'win':'deal');ParlorVoice.set(prefs.voice);
    if(endingVoice)ParlorVoice.sequence(endingVoice.ids,endingVoice.p,people[endingVoice.p],.06);
    else voice(s.winner,'win',.08);
    endingVoice=null;
  }
  function cardVoiceKey(p,combo){const prefix=p===1||p===3?'f':'m',ranks={3:'3',4:'4',5:'5',6:'6',7:'7',8:'8',9:'9',10:'10',11:'j',12:'q',13:'k',14:'a',15:'2',16:'small_joker',17:'big_joker'};if(combo.type==='single')return prefix+'_single_'+ranks[combo.high];if(combo.type==='pair')return prefix+'_pair_'+ranks[combo.high];if(combo.type==='bomb')return prefix==='f'?'f_bomb':'m_combo_bomb';if(combo.type==='rocket')return prefix==='f'?'f_combo_rocket':'m_rocket';const type=combo.type.startsWith('plane')?'plane':combo.type;return prefix+'_combo_'+type;}
  function announceCards(p,combo,finished=false){const cardId=cardVoiceKey(p,combo),ids=[cardId];if(!finished&&active.hands[p].length===1)ids.push(voiceKey(p,'one'));if(finished){endingVoice={p,ids:[cardId,voiceKey(p,'win')].filter(Boolean)};return;}window.ParlorVoice?.set(prefs.voice);window.ParlorVoice?.sequence(ids.filter(Boolean),p,people[p],.035);}
  function hintMoves(hand,target){
    const tier=m=>target?(m.type===target.type?0:m.type==='bomb'?1:m.type==='rocket'?2:3):(m.type==='bomb'?1:m.type==='rocket'?2:0);
    const cardOrder=(a,b)=>{const ar=a.cards.map(E.rank).sort((x,y)=>x-y),br=b.cards.map(E.rank).sort((x,y)=>x-y);for(let i=0;i<Math.min(ar.length,br.length);i++)if(ar[i]!==br[i])return ar[i]-br[i];return ar.length-br.length;};
    return E.moves(hand,target).slice().sort((a,b)=>tier(a)-tier(b)||a.n-b.n||a.high-b.high||cardOrder(a,b));
  }
  function ddRules(){return '<div class="rule-block"><h3>一副牌，三个人，两方阵营</h3><ol><li>每人 17 张牌，另留 3 张底牌。叫地主后，其他人可以抢地主；有人抢走时，最初叫牌者还有一次抢回机会。无人叫牌就重新发牌。</li><li>每次抢地主倍数 ×2。地主拿走底牌并先出牌。加倍阶段，各自选择是否 ×2。</li><li>跟牌需要同牌型、同张数且更大。炸弹可压普通牌，王炸最大。连续两家不出后，最后出牌者重新领出。</li><li>地主出完即地主胜；任何一名农民出完，两位农民共同获胜。</li></ol></div><div class="rule-block"><h3>出牌小抄</h3><p>大小王 ＞ 2 ＞ A ＞ K … ＞ 3。顺子、连对和飞机不能包含 2 或大小王。</p><table class="rule-table"><tr><th>牌型</th><th>示例</th></tr><tr><td>三带一 / 三带二</td><td>333＋4 / 333＋44</td></tr><tr><td>顺子</td><td>34567（至少 5 张）</td></tr><tr><td>连对</td><td>334455（至少 3 对）</td></tr><tr><td>飞机</td><td>333444，或带 56 / 5566</td></tr><tr><td>四带二 / 四带两对</td><td>3333＋45 / 3333＋4455</td></tr><tr><td>炸弹 / 王炸</td><td>四张同点 / 大小王</td></tr></table><p>本馆允许四带二中的两张牌为一对；飞机单翅允许对子作两张单牌，但翅膀不能使用机身点数。四带二不算炸弹。</p></div><div class="rule-block"><h3>每一分都有来处</h3><p>底分 10。地主与每位农民分别结算：10 × 叫抢倍数 × 炸弹倍数 × 春天倍数 × 地主加倍 × 该农民加倍。三人总分始终为零。<br>炸弹或王炸每次 ×2；地主获胜且农民一张未出，或农民获胜且地主只出过一次，为春天 / 反春，再 ×2。<br>每次轮到你有 25 秒；超时会自动出牌。点“托管”可交给牌友代打。可随时暂停回小馆。</p></div>';}
  function ddMood(s,p){if(s.phase==='over')return (s.landlord===s.winner)===(s.landlord===p)?'proud':'surprised';return ['bomb','rocket','plane','plane1','plane2'].includes(s.last?.combo?.type)?s.last.player===p?'proud':'surprised':'';}
  function seatPlay(s,p){const x=s.table[p];return !x?'':x.pass?'<div class="pass">不出</div>':'<div class="played-cards">'+cards(x.cards)+'</div><small>'+x.combo.label+'</small>';}
  function ddRole(s,p){return s.landlord===null?'准备叫牌':s.landlord===p?'地主':'农民';}
  function renderDD(){const s=active,playing=s.phase==='play',myTurn=s.turn===0,combo=E.classify([...selected],s.last&&s.last.combo),legal=playing&&myTurn&&!auto&&E.beats(combo,s.last&&s.last.combo);
    const opponents=[2,1].map((p,i)=>'<div class="opponent '+(i?'right':'')+'">'+avatar(p,s.turn===p&&s.phase!=='over',ddMood(s,p))+'<div><strong>'+people[p]+' <small class="role '+(s.landlord===p?'':'farmer')+'">'+ddRole(s,p)+'</small></strong><small class="card-count"><b>'+s.hands[p].length+'</b> 张牌'+(s.doubles[p]===2?' · 加倍':'')+'</small></div></div>').join('');
    let center='',actions='';
    if(s.phase==='bid'){center='<div class="bid-status"><div class="eyebrow">A GOOD HAND STARTS HERE</div><h2>'+(s.finalBid?'最后一次抢地主':s.candidate===null?'谁来当地主？':people[s.candidate]+'暂为地主')+'</h2><p>'+s.bids.map((b,p)=>b?people[p]+' · '+b:'').filter(Boolean).join('　')+'</p></div>';actions=myTurn?button('bid-no',s.candidate===null?'不叫':'不抢','secondary')+button('bid-yes',s.candidate===null?'叫地主':'抢地主 ×2','primary'):'<span class="wait-label">'+people[s.turn]+'正在考虑…</span>';}
    else if(s.phase==='redeal'){center='<div class="bid-status"><h2>这手都不叫</h2><p>把牌洗一洗，再来一手。</p></div>';actions=button('redeal','重新发牌','primary');}
    else if(s.phase==='double'){center='<div class="bid-status"><h2>'+people[s.landlord]+'当地主</h2><p>底牌已亮，你是'+(s.landlord===0?'地主':'农民')+'。要不要加倍？</p></div>';actions=button('double-no','不加倍','secondary')+button('double-yes','加倍 ×2','primary');}
    else {center='<div class="played-seats"><div class="played-seat">'+seatPlay(s,2)+'</div><div class="played-seat right">'+seatPlay(s,1)+'</div></div><div class="my-played">'+seatPlay(s,0)+'</div>';actions=myTurn&&!auto?button('pass','不出','ghost',!s.last)+button('hint','提示','secondary')+button('play','出牌'+(selected.size?' '+selected.size:''),'primary',!legal):'<span class="wait-label">'+(auto&&myTurn?'正在为你代打…':people[s.turn]+'正在出牌…')+'</span>';}
    app.innerHTML='<section class="game dd-game">'+gameHeader('经典斗地主',difficultyNames[sessionDifficulty]+'牌友 · 经典洗牌')+'<div class="table-meta"><span>底分 10</span><div class="bottom-cards">'+(s.landlord===null?cards([null,null,null],true):cards(s.bottom,true))+'</div><span>当前 ×'+E.factor(s)+'</span></div><div class="opponents">'+opponents+'</div><div class="table-center"><div class="table-word">小馆</div>'+center+'</div><div class="turn-note">'+(s.phase==='play'||s.phase==='bid'?myTurn&&!auto?'<b id="countdown">'+left+'</b><span>'+(s.phase==='bid'?'轮到你叫牌':s.last?'轮到你 · 跟牌或不出':'你有出牌权')+'</span>':'<span>一手一手，慢慢来。</span>':s.phase==='double'?'<span>只影响本局积分</span>':'')+'</div><div class="actionbar" id="actions">'+actions+'</div>'+handHTML(s)+'</section>';
  }
  function doPlay(p,ids){rememberCards(ids,p===0?'.hand':'.avatar.a'+p);E.play(active,p,ids);if(ids.length){const c=E.classify(ids),big=['bomb','rocket','plane','plane1','plane2'].includes(c.type),kind=c.type.startsWith('plane')?'plane':c.type;sound(big?kind:'play');announceCards(p,c,active.hands[p].length===0);if(big)burst(c.label,c.type==='bomb'||c.type==='rocket'?'本局倍数 ×2':'连贯出击',kind);}else{sound('pass');voice(p,'pass');}}
  function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);}
  function signed(n){return (n>0?'+':'')+n.toLocaleString('zh-CN');}
  function button(action,text,cls='secondary',disabled=false,extra=''){return '<button type="button" class="'+cls+'" data-action="'+action+'" '+(disabled?'disabled ':'')+extra+'>'+text+'</button>';}
  function updatePreview(){
    if(active.mode!=='realm')return;
    Jade.handStatus(app,active.hands[0].length,selected.size);
    if(active.phase!=='arrange')return;
    const picked=[...selected];
    let fits=false;
    const instruction=app.querySelector('.realm-instruction');
    const heading=instruction.querySelector('h2'),description=instruction.querySelector('p');
    if(!instruction.dataset.heading){
      instruction.dataset.heading=heading.textContent;
      instruction.dataset.description=description.textContent;
    }
    heading.textContent=instruction.dataset.heading;
    description.textContent=instruction.dataset.description;
    instruction.classList.toggle('aiming',!!picked.length);
    app.querySelectorAll('.zone:not(.closed)').forEach(el=>{
      const z=Number(el.dataset.zone),row=active.boards[0][z],space=E.caps[z]-row.length;
      const suggestion=realmSuggestedZone===z;
      const fitsHere=!!picked.length&&picked.length<=space&&(realmSuggestedZone===null||suggestion);
      fits=fits||fitsHere;
      el.classList.toggle('suggesting',suggestion);
      el.classList.toggle('active-drop',fitsHere);
      if(!space)return;
      el.setAttribute('aria-label',E.realmNames[z]+(fitsHere?'，点此放入已选的 '+picked.length+' 张牌':'，还差 '+space+' 张，点此查看建议'));
      el.querySelectorAll('.slot').forEach((slot,i)=>{
        const id=fitsHere?picked[i]:undefined;
        Jade.preview(slot,id);
      });
      const result=fitsHere?E.realmEval(row.concat(picked),z):null;
      const detail=el.querySelector('.zone-power');
      if(detail)detail.textContent=result?(suggestion?'再点'+E.realmNames[z]+'放入':spellLabel(result,z)):fitsHere?'还差 '+(space-picked.length)+' 张':'';
      if(suggestion&&result){
        heading.textContent=ParlorFX.spellInfo(result.label,z)?.name||'灵光一击';
        description.textContent=E.realmNames[z]+'　'+result.label+'　'+result.power+' 灵力';
      }
    });
    app.querySelector('.hand-hint').textContent=realmSuggestedZone!==null?E.realmNames[realmSuggestedZone]+'建议已选 · 再点该界放入':!picked.length?(E.realmReady(active,0)?'点阵中未锁定的牌可取回':'点 ＋ 看推荐　·　也可滑选手牌'):fits?'选择亮起的区域放入':'空位不足 · 少选几张或取回已放的牌';
  }
  function spellLabel(e,z){return e.label+' · '+(ParlorFX.spellInfo(e.label,z)?.name||'灵光一击')+' '+e.power;}
  function editBoard(change){
    const s=active;
    if(s.phase!=='arrange')throw Error('当前无法调整牌阵');
    const before={hand:s.hands[0].slice(),board:s.boards[0].map(row=>row.slice())};
    try{change();}catch(e){s.hands[0]=before.hand;s.boards[0]=before.board;flights=[];throw e;}
    if(before.board.some((row,z)=>row.join()!==s.boards[0][z].join())){
      s.undo=(s.undo||[]).slice(-15);s.undo.push(before);
    }
  }
  function undoBoard(){
    if(active.phase!=='arrange'||!active.undo?.length)return;
    const old=active.undo.pop();
    active.hands[0]=old.hand;active.boards[0]=old.board;
    flights=[];hideToast();afterAction();sound('tap');
  }




  function rewardButton(){return ParlorPlatform.canReward()?button('reward-author','♡ 赞赏作者','reward-cta',rewardPending):'';}
  let rewardPending=false;
  async function reward(){
    if(rewardPending||!ParlorPlatform.canReward())return;
    rewardPending=true;persist();
    const toggle=()=>document.querySelectorAll('[data-action="reward-author"]').forEach(b=>b.disabled=rewardPending);
    toggle();
    try{await ParlorPlatform.reward();}
    catch(e){if(e?.errCode!==20002&&!/cancel|取消/i.test(e?.errMsg||''))toast('暂时无法打开赞赏，请稍后再试');}
    finally{rewardPending=false;toggle();}
  }
  function socialControls(result){
    const P=window.ParlorPlatform;
    const parts=rewardButton()+(result&&P.supports('share',9530)?button('share-result','分享战绩','secondary'):'')+
      (result&&P.supports('interactionOpenApi',9490)?button('comment-result','去评论区晒成绩','secondary'):'');
    return '<div class="social-controls">'+parts+'</div>';
  }
  function haptic(type){if(prefs.haptics)window.ParlorPlatform.haptic(type);}
  const shareArt=new Image();shareArt.src='./roster.webp';
  function resultName(g){
    return g.party?'仙法斗仙 · '+H.characters[g.party[0]].name:g.day?new Date(g.day*86400000).toISOString().slice(5,10)+' 同局挑战':'经典斗仙';
  }
  function resultText(){const placing=1+active.scores.filter(v=>v>active.scores[0]).length;return '我在斗仙牌「'+resultName(active)+'」拿到 '+signed(active.scores[0])+' 分，第 '+placing+' 名！'+(active.day?'同一手牌，你能超过我吗？':'来比比你的布阵！');}
  function resultImage(){
    const g=active,c=document.createElement('canvas');c.width=960;c.height=640;
    const pen=c.getContext('2d'),grad=pen.createLinearGradient(0,0,960,600),id=g.party?.[0]??(g.day?3:0);
    grad.addColorStop(0,'#193d49');grad.addColorStop(1,'#071427');pen.fillStyle=grad;pen.fillRect(0,0,960,640);
    if(shareArt.naturalWidth){
      const w=shareArt.naturalWidth/3;pen.drawImage(shareArt,id%3*w,Math.floor(id/3)*w,w,w,470,0,500,500);
      const veil=pen.createLinearGradient(470,0,930,0);veil.addColorStop(0,'#102939');veil.addColorStop(.42,'#10293900');pen.fillStyle=veil;pen.fillRect(470,0,500,500);
    }
    const fade=pen.createLinearGradient(0,290,0,510);fade.addColorStop(0,'#0a1c2d00');fade.addColorStop(1,'#0a1c2d');pen.fillStyle=fade;pen.fillRect(0,290,960,360);
    pen.strokeStyle='#c8a76d';pen.lineWidth=2;pen.strokeRect(21,21,918,598);
    const line=(text,x,y,font,color)=>{pen.fillStyle=color;pen.font=font;pen.fillText(text,x,y);};
    line('牌 局 小 馆    /    斗 仙 牌',62,84,'25px sans-serif','#a2d9d4');
    line(resultName(g),60,159,'bold 42px serif','#ffe5b1');
    line(signed(g.scores[0]),57,289,'bold 114px Georgia','#ffda87');
    line('四轮总分    ·    第 '+(1+g.scores.filter(x=>x>g.scores[0]).length)+' 名',62,346,'28px sans-serif','#f9edd5');
    g.results.forEach((r,i)=>{const x=62+218*i;line('第 '+(i+1)+' 轮',x,445,'23px sans-serif','#abcacb');line(signed(r.delta[0]),x,502,'bold 42px Georgia',r.delta[0]>=0?'#ffdf95':'#c8d9e5');});
    pen.fillStyle='#d9bc785f';pen.fillRect(60,532,840,1);
    line(g.day?'同一手牌，换你来布阵。':'四人斗法，谁能一举夺魁？',62,586,'28px serif','#ffe3af');
    return c.toDataURL('image/png');
  }
  async function socialAction(a,el){const P=window.ParlorPlatform;el.disabled=true;persist();try{if(a==='share-result'){await P.perform('share',{type:'image',image_resource:resultImage()});return;}if(a==='comment-result'){await P.perform('interactionOpenApi',{payload:{action:'post_comment',content:resultText()},saveToAlbum:false});return;}}catch(e){if(e.errCode!==20002)toast(e.errCode===15404||e.errCode===15503?'今天操作次数较多，明天再试':e.errMsg||'当前环境暂不支持，请稍后再试');}finally{el.disabled=false;}}
  function card(id,options={}){
    const back=id===null,red=!back&&(id===53||id<52&&(id%4===1||id%4===3)),joker=id>=52;
    const classes=['playing-card',red?'red':'',joker?'joker':'',back?'back':'',options.mini?'mini':'',options.locked?'locked':'',options.selected?'selected':''].filter(Boolean).join(' ');
    const interactive=options.hand||options.zone!==undefined;
    const attrs=options.hand?' data-card="'+id+'" aria-pressed="'+!!options.selected+'"':options.zone!==undefined?' data-action="take" data-card-id="'+id+'" data-zone="'+options.zone+'"':'';
    const label=back?'未公开的牌':joker?E.face(id):E.suits[id%4]+E.face(id);
    return '<'+(interactive?'button type="button"':'span')+' class="'+classes+'" data-visual-card="'+id+'" '+attrs+' aria-label="'+label+(options.locked?'，飞升牌已锁定':'')+'" style="--i:'+(options.i||0)+'">'+(back?'':'<span class="card-corner">'+E.face(id)+'<i>'+(joker?'':E.suits[id%4])+'</i></span><span class="pip-center">'+(joker?'♛':E.suits[id%4])+'</span>')+'</'+(interactive?'button':'span')+'>';
  }
  function cards(ids,mini=false){return ids.map((id,i)=>card(id,{mini,i})).join('');}
  function toast(text){const el=document.getElementById('toast');el.textContent=text;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2300);}
  function hideToast(){clearTimeout(toastTimer);document.getElementById('toast').classList.remove('show');}
  function rememberCards(ids,source){if(!prefs.motion)return;flights=ids.map(id=>{const el=document.querySelector(source+' [data-visual-card="'+id+'"]')||document.querySelector(source);if(!el)return null;const r=el.getBoundingClientRect();return {id,x:r.left,y:r.top,width:r.width};}).filter(Boolean);}
  function animateCards(){
    if(active.mode!=='realm'){animateTableCards();return;}
    const pending=flights;flights=[];
    if(!prefs.motion)return;
    pending.forEach((f,i)=>{
      const el=document.querySelector('.realm-board [data-visual-card="'+f.id+'"]');
      if(!el?.animate)return;
      el.closest('.zone')?.classList.add('landing');
      const r=el.getBoundingClientRect(),stage=window.ParlorStage;
      const dx=(f.x-r.left)/stage.scale,dy=(f.y-r.top)/stage.scale;
      const x=stage.rotated?dy:dx,y=stage.rotated?-dx:dy;
      const tilt=Math.sign(x)*8;
      // Keep the real button at its landing position even during a fast undo.
      const ghost=el.cloneNode(true);
      ghost.removeAttribute('data-action');
      ghost.removeAttribute('data-visual-card');
      ghost.tabIndex=-1;
      ghost.setAttribute('aria-hidden','true');
      ghost.inert=true;
      Object.assign(ghost.style,{position:'absolute',pointerEvents:'none',margin:'0',
        left:el.offsetLeft+'px',top:el.offsetTop+'px',width:el.offsetWidth+'px',height:el.offsetHeight+'px',zIndex:'5'});
      el.offsetParent.appendChild(ghost);
      el.style.opacity='0';
      const flight=ghost.animate([
        {transform:'translate('+x+'px,'+y+'px) rotate('+tilt+'deg) scale(1.4)',opacity:.6},
        {transform:'translate('+x*.36+'px,'+(y*.32-24)+'px) rotate('+(tilt*.64)+'deg) scale(1.19)',opacity:1,offset:.5},
        {transform:'translateY(2px) scale(.97)',offset:.9},
        {transform:'none'}],{duration:ParlorFeel.config.drop,delay:Math.min(i,5)*8,fill:'backwards',easing:'cubic-bezier(.28,.7,.43,1)'});
      flight.onfinish=flight.oncancel=()=>{ghost.remove();el.style.opacity='';};
    });
  }
  function animateTableCards(){if(!prefs.motion){flights=[];return;}flights.forEach((f,i)=>{const el=document.querySelector('.table-center [data-visual-card="'+f.id+'"], .realm-board [data-visual-card="'+f.id+'"]');if(!el||!el.animate)return;
const r=el.getBoundingClientRect(),stage=window.ParlorStage,dx=(f.x-r.left)/stage.scale,dy=(f.y-r.top)/stage.scale;
    el.animate([{transform:'translate('+(stage.rotated?dy:dx)+'px,'+(stage.rotated?-dx:dy)+'px) scale('+Math.min(1.5,f.width/r.width)+')',opacity:.4},{transform:'translate(0,0) scale(1)',opacity:1}],{duration:360,delay:i*18,easing:'cubic-bezier(.18,.75,.24,1)'});});flights=[];}
  function sound(type='tap'){window.ParlorSound.set(prefs.sound);window.ParlorSound.play(type,prefs.motion?(type==='clash'?.37:type==='ascend'?.63:type==='seal'||type==='place'?.26:0):0);}
  function voiceKey(p,cue){if(view==="game"&&active?.party)p=[1,2,3,3,1,2][active.party[p]];if(p===3&&window.ParlorVoice?.has('q_'+cue))return 'q_'+cue;const prefix=p===1||p===3?'f':'m',id=prefix+'_'+cue;return window.ParlorVoice?.has(id)?id:null;}
  function voice(p,cue,delay=0){const id=voiceKey(p,cue);window.ParlorVoice?.set(prefs.voice);if(id)window.ParlorVoice?.say(id,p,people[p],delay,{kind:cue==='win'||cue==='sweep'?'result':cue==='ascend'||cue==='realm'?'callout':'card'});}
  function spellVoice(p,info){if(!prefs.voice||!info)return;window.ParlorVoice?.set(true);const id=voiceKey(p,'spell_'+info.key);if(id)window.ParlorVoice.say(id,p,people[p],0,{kind:'callout',cooldown:2200});}
  function duelMS(a){return ParlorBattle.duration(a)*(prefs.speed===1?1:.55);}
  function realmDuelCue(n,previewMS){
    if(n.beat===0){sound('flip');return;}
    if(n.beat===1){sound('charge');return;}
    const a=n.action;if(!a)return;
    const delay=prefs.motion&&prefs.spells?(previewMS||duelMS(a))*ParlorBattle.impact(a)/1000:0;
    ParlorSound.set(prefs.sound);
    if(a.info){
      if(delay&&a.info.level>=2)ParlorSound.play('invoke',0,n.z);
      ParlorSound.play('spell-'+a.info.key,delay,n.z);
      if(previewMS&&prefs.voice){ParlorVoice.set(true);ParlorVoice.say(voiceKey(0,'spell_'+a.info.key),0,people[0],0,{kind:'preview'});}
      else if(a.net[0]!==null)spellVoice(a.winner,a.info);
    }else ParlorSound.play('pulse',delay,n.z);
  }
  function suggestRealmZone(z){
    const ids=E.realmHint(active,0,z);selected=new Set(ids);realmSuggestedZone=ids.length?z:null;updateSelection();
    if(ids.length)hideToast();else toast(E.realmNames[z]+'已经填满');
  }
  function burst(title,sub='',kind='ascend'){if(!prefs.motion){toast(title+(sub?' · '+sub:''));return;}window.ParlorFX?.play(title,sub,kind);}
  function rewardParticles(strong=false){
    if(!prefs.motion)return '';const count=strong?18:12;
    return '<div class="reward-particles '+(strong?'strong':'')+'" aria-hidden="true">'+Array.from({length:count},(_,i)=>{const dx=((i*47)%19-9)*(strong?8:6),mx=Math.round(dx*.48),apex=-(46+(i*29)%52),fall=14+(i*17)%28,rot=((i*83)%240)-120,midRot=Math.round(rot*.45),delay=(i%4)*18;return '<i style="--dx:'+dx+'px;--mx:'+mx+'px;--apex:'+apex+'px;--fall:'+fall+'px;--rot:'+rot+'deg;--mid-rot:'+midRot+'deg;--delay:'+delay+'ms"></i>';}).join('')+'</div>';
  }
  let impactTimer,beatClock=null;
  function saveBeat(){
    const clock=beatClock;
    if(!clock||active!==clock.game||clock.step!==active.presentationStep)return;
    active.presentationFraction=Math.max(0,Math.min(.999,(performance.now()-clock.start)/clock.ms));
    beatClock=null;
  }
  function beatLength(q){
    return (q.action?ParlorBattle.duration(q.action):ParlorFeel.duration(q))*(prefs.motion?(prefs.speed===1?1:.55):.25);
  }
  function stopTimers(){beatClock=null;clearInterval(clockTimer);clockTimer=null;clearTimeout(timer);clearTimeout(impactTimer);timer=null;}
  function topbar(){return '<header class="topbar"><button class="brand" data-action="lobby"><span class="seal">牌<br>馆</span><span><strong>牌局小馆</strong></span></button>'+button('settings',Jade.icon('settings'),'iconbtn',false,'aria-label="设置"')+'</header>';}
  function nav(){return '<nav class="nav" aria-label="主导航">'+[['lobby','home','小馆'],['records','scroll','战绩'],['rules','book','玩法']].map(([a,i,t])=>button(a,Jade.icon(i)+t,view===a?'active':'')).join('')+'</nav>';}
  const rank=window.ParlorRank;
  let board=1,period='week',rankView=0;
  function rankEntry(){
    return rank.enabled()?button('ranks',Jade.icon('peak')+'排行榜','rank-entry',false,'data-rank-entry'):'';
  }
  function publishPanel(){
    if(!rank.enabled()||active?.mode!=='realm'||active.phase!=='over')return '';
    const lane=H.mode(active),entries=H.group(history,lane);
    if(lane==='daily'&&active.day!==H.today())return '<p>本局已跨日，成绩保存在本机。</p>';
    const scores=rank.scores(entries,lane),sent=scores.every((_,i)=>active.sent?.[i]);
    return '<div class="publish-rank" data-rank-entry><div><strong>单局 '+signed(scores[0])+(lane==='daily'?'　今日同局':scores.length===2?'　近五局均分 '+signed(scores[1]):'　再打 '+(5-entries.length)+' 局可上均分榜')+'</strong><small>提交后，昵称与成绩可在公开榜单展示</small></div>'+
      button('publish-score',sent?'已提交':active.sending?'提交中…':active.sent?.[0]?'补交均分':'提交成绩','primary',sent||active.sending)+rankEntry()+'</div>';
  }
  function syncPublish(){
    const box=overlay.querySelector('.publish-rank');
    if(box)box.outerHTML=publishPanel();
  }
  async function publishScore(){
    if(!rank.enabled()||modalKind!=='finish'||active?.mode!=='realm'||active.phase!=='over'||active.sending)return;
    const game=active;
    if(game.day&&game.day!==H.today()){syncPublish();return;}
    try{const task=rank.submit(game,history);syncPublish();await task;if(active===game&&modalKind==='finish')toast('成绩已提交，榜单保留本期最高分');}
    catch(e){if(active===game)toast(!rank.enabled()?'排行榜暂未开放':game.sent?.[0]?'单局已提交，均分可稍后补交':'提交未完成，请稍后再试');}
    finally{if(active===game)syncPublish();}
  }
  function mineText(m){
    switch(m.status){
      case 'EXACT':return '第 '+m.rank+' 名　'+signed(m.score)+' 分';
      case 'OVER_LIMIT':return '500 名以外';
      case 'NO_SCORE':return '本期暂无成绩';
      case 'NOT_PARTICIPATING':return '尚未参与';
      default:return '暂时无法查询';
    }
  }
  async function openRanks(){
    if(!rank.enabled())return;
    const token=++rankView;
    const fromResult=modalKind==='finish'||modalKind==='rank-result';
    const tabs=(items,a,selected)=>items.map(([k,v])=>button(a,v,k===selected?'on':'',false,'data-value="'+k+'" aria-pressed="'+(k===selected)+'"')).join('');
    if(board===5)period='day';
    const info=board===5?'每日同一手牌，取今日提交的最高分。':(board>2?'仙法':'经典')+(board%2?'模式取本期最高分。':'模式取最近五局均分，按本期最高均分排名。');
    modal('三界排行榜','<div class="rank-tabs"><div>'+tabs([[1,'经典单局'],[2,'经典均分'],[3,'仙法单局'],[4,'仙法均分'],[5,'今日同局']],'rank-board',board)+'</div><div>'+(board===5?'':tabs([['day','今日'],['week','本周'],['month','本月'],['all','总榜']],'rank-period',period))+'</div></div><div class="rank-note">'+info+' 同分先提交者在前。</div><section class="ladder" aria-live="polite">正在读取榜单…</section>',fromResult?'rank-result':'rank');
    const box=overlay.querySelector('.ladder');
    try{
      const {rows,mine}=await rank.read(board,period);
      if(token!==rankView||!box.isConnected)return;
      box.innerHTML='<header>我的排名 <b>'+esc(mineText(mine))+'</b></header>'+
        (rows.length?'<div class="rank-scroll">'+rows.map(r=>'<div class="ladder-row"><b>'+esc(r.rank)+'</b><span>'+esc(r.nickname||'无名牌友')+'</span><strong>'+esc(signed(r.score))+'</strong></div>').join('')+'</div>':'<p>本期还没有人上榜</p>')+
        '<small>显示前 100 名 · 北京时间更新 · 四轮结算后可主动提交</small>';
    }catch(e){
      if(!box.isConnected||token!==rankView)return;
      if(!rank.enabled()){action('close');toast('排行榜暂未开放，战绩仍保存在本机');return;}
      box.innerHTML='<p>'+(e?.errCode===2002?'榜单正在更新':e?.errCode===2009?'查询较多，请稍后重试':'暂时无法读取榜单')+'</p>'+button('ranks','重新读取','secondary');
    }
  }
  const H=window.ParlorHeroes;
  const roster=window.ParlorRoster.create({prefs,app,button,card,modal,closeModal,toast,persist,sound,haptic,render,afterAction,signed,difficultyNames,get:()=>active,history:()=>history,difficulty:()=>sessionDifficulty,kind:()=>modalKind,social:true,launch:opts=>start(opts)});
  function renderLobby(){
    app.innerHTML='<section class="shrine">'+topbar()+
      '<div class="shrine-body"><div class="shrine-copy"><div class="inscription">'+Jade.sigils(crest)+'</div><h1>斗仙牌</h1><p>'+Jade.cloud()+'四人布阵　以牌御法'+Jade.cloud()+'</p>'+
      roster.lobby(active)+
      '</div><div class="mandala">'+Jade.fan(card)+
      people.map((p,i)=>button(i?'hero-pick':'hero-fan','<i></i><span>'+p+'</span>','wuxia wuxia-'+i,false,'data-value="'+(i-1)+'" aria-label="'+(i?'查看'+p:'选择角色')+'"')).join('')+'</div></div>'+
      '<footer>'+button('hero-hall',Jade.icon('star')+'角色','')+button('rules',Jade.icon('book')+'玩法','')+button('records',Jade.icon('scroll')+'战绩','')+rankEntry()+button('intro-dd','♠ 斗地主','dd-entry'+(ddSlot?' saved':''),false,'aria-label="斗地主"')+'</footer>'+
      '<div class="save-note" role="status">'+esc(store.notice())+'</div></section>';
  }
  function renderRecords(dd=false){const entries=dd?ddHistory:history;const win=entries.filter(x=>x.win).length;
    app.innerHTML='<section class="lobby">'+topbar()+'<div class="page"><h1>牌桌上的小记</h1><div class="tabrow">'+button('realm-records','斗仙牌',dd?'':'active')+button('dd-records','斗地主',dd?'active':'')+'</div><div class="stats"><div class="stat"><strong>'+entries.length+'</strong><small>最近对局</small></div><div class="stat"><strong>'+(entries.length?Math.round(win/entries.length*100):0)+'<small>%</small></strong><small>胜局占比</small></div><div class="stat"><strong>'+signed(entries.reduce((a,b)=>a+b.score,0))+'</strong><small>累计积分</small></div></div><p>'+(dd?'显示最近 60 局。':'保留最近 60 局成绩，新版最近 8 局可换牌复盘。')+'</p>'+(!entries.length?'<div class="empty">♧<br>茶已经泡好，<br>来打一局，留下第一笔。</div>':entries.map((x,i)=>'<div class="record"><div>'+(dd?'斗地主':'斗仙牌')+' · '+esc(x.label)+'<p>'+new Date(x.time).toLocaleDateString('zh-CN')+' · '+difficultyNames[x.difficulty]+'牌友</p></div><strong class="'+(x.score>=0?'score-pos':'score-neg')+'">'+signed(x.score)+'</strong>'+(!dd&&x.rounds?.length?button('study-history','换牌复盘','record-study',false,'data-index="'+i+'"'):'')+'</div>').join(''))+'</div>'+nav()+'</section>';
  }
  function realmRules(){return Jade.guide(crest,button);}
  function rulesHTML(){return realmRules();}
  function renderRules(){app.innerHTML='<section class="lobby">'+topbar()+'<div class="page"><h1>这桌怎么玩</h1><p>点空位看建议，再点一次就能放牌。</p>'+rulesHTML()+'</div>'+nav()+'</section>';}
  function modal(title,body,kind){saveBeat();stopTimers();window.ParlorSound.stop();window.ParlorVoice?.stop();window.ParlorFX?.stop();if(kind==='settings')body=socialControls(false)+'<div class="settings-row"><span>仙法演出<small>牌型专属特效 · 可单独关闭对比</small></span>'+button('spells',prefs.spells?'开':'关','toggle '+(prefs.spells?'on':''))+'</div><div class="settings-row"><span>触感反馈<small>落牌轻振，锁阵和高分加重</small></span>'+button('haptics',prefs.haptics?'开':'关','toggle '+(prefs.haptics?'on':''))+'</div>'+body;app.classList.add('scene-paused');modalKind=kind;overlay.innerHTML='<div class="shade"><section class="modal" data-pane="'+kind+'" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="modal-head"><h2>'+title+'</h2>'+button('close','×','iconbtn',false,'aria-label="关闭弹窗"')+'</div>'+body+'</section></div>';Jade.focus(overlay.querySelector(kind==='intro'?'[data-action=start]':kind==='finish'?'[data-action=again]':'button'));}
  function closeModal(){Jade.restore(app);overlay.innerHTML='';modalKind='';app.classList.remove('scene-paused');window.ParlorFX?.stop();}
  function intro(mode){if(mode==='dd'){ddIntro();return;}introMode='realm';modal('斗仙牌',Jade.entry(crest,button,difficultyNames,prefs.difficulty,!!active),'intro');}
  function settings(){modal('小馆设置','<div class="settings-row"><span>牌桌音效<small>洗牌、落牌与胜负提示</small></span>'+button('sound',prefs.sound?'开':'关','toggle '+(prefs.sound?'on':''))+'</div><div class="settings-row"><span>角色语音<small>仙法喊招、报牌与胜局</small></span>'+button('voice',prefs.voice?'开':'关','toggle '+(prefs.voice?'on':''))+'</div><div class="settings-row"><span>牌桌动效<small>关闭后使用轻量提示</small></span>'+button('motion',prefs.motion?'开':'关','toggle '+(prefs.motion?'on':''))+'</div><div class="settings-row"><span>对局节奏<small>调整出牌与仙法演出时长</small></span>'+button('speed',prefs.speed===1?'悠闲':'利落','toggle')+'</div><p class="pause-note">'+esc(store.notice()||'进度和战绩保存在当前设备。')+' '+(ParlorPlatform.version()?'关注作者可点右上角「···」里的「关注」。':'')+'</p>'+button('close','知道了','primary wide'),'settings');}
  function avatar(p,turn=false,mood=''){if(view==='game'&&active?.party)return roster.avatar(active.party[p]);return '<div class="avatar pixel-avatar a'+p+(turn?' turn':'')+'" data-mood="'+(mood||'neutral')+'" role="img" aria-label="'+people[p]+'的头像'+(turn?'，当前出牌':'')+(mood==='proud'?'，得意':mood==='surprised'?'，惊讶':'')+'"><img src="./portrait-'+['you','alan','laolu','qinghe'][p]+(mood?'-'+mood:'')+'.webp" alt="" width="96" height="96" draggable="false"></div>';}
  function gameHeader(title,subtitle){return '<header class="game-header">'+button('leave','‹','iconbtn',false,'aria-label="暂停或返回小馆"')+'<div class="game-title"><strong>'+title+'</strong><small>'+subtitle+'</small></div><div class="game-tools">'+button('game-log',Jade.icon('scroll'),'iconbtn',false,'aria-label="对局记录"')+button('game-help','?','iconbtn',false,'aria-label="玩法规则"')+button('settings',Jade.icon('settings'),'iconbtn',false,'aria-label="设置"')+'</div></header>';}
  function render(){
    people.splice(0,4,...(view==='game'&&active?.party?['你',...active.party.slice(1).map(i=>H.characters[i].name)]:['你','阿岚','老陆','青禾']));
    stopTimers();
    app.classList.toggle('scene-paused',!!modalKind||!!(active?.mode==='realm'&&active.phase==='result'&&active.presentationPaused));
    document.getElementById('shell').classList.toggle('no-motion',!prefs.motion);
    if(view==='game'&&active){
      if(active.mode==='dd'){renderDD();schedule();return;}
      const previousWorld=app.querySelector('.realm-game')?.dataset.world;
      renderRealm();
      roster.decorate(active);
      const game=app.querySelector('.realm-game');
      game.dataset.round=String(active.round);
      if(!game.dataset.world)game.dataset.world=[0,0,1,1,2][active.round];
      const sky=document.createElement('div');
      sky.className='realm-sky';
      sky.setAttribute('aria-hidden','true');
      if(prefs.motion){
        if(previousWorld!==game.dataset.world)sky.classList.add('world-change');
        if(active.phase==='arrange'||active.phase==='discard') {
          // Retain the drift phase on taps, even when the board re-renders.
          const offset=-(performance.now()%12000);
          sky.innerHTML=Array.from({length:14},(_,i)=>'<i class="mote" style="left:'+((i*37+4)%98)+'%;top:'+(46+(i*19)%50)+'%;animation-delay:'+(offset-i*798)+'ms"></i>').join('');
        }
      }
      game.insertBefore(sky,game.firstChild);
      if(active.phase==='arrange'||active.phase==='discard')updatePreview();
      schedule();
    }else if(view==='records')renderRecords();
    else if(view==='rules')renderRules();
    else renderLobby();
  }
  function handHTML(s){
    const hand=s.hands[0],rows=[hand];
    const enabled=s.mode==='realm'&&['arrange','discard'].includes(s.phase)||s.mode==='dd'&&s.phase==='play'&&s.turn===0&&!auto;
    return '<section class="hand-panel"><div class="hand-heading"><strong>'+((s.mode==='dd'?'手牌 ':'你的手牌 · ')+hand.length+' 张')+(s.mode==='dd'&&s.landlord!==null?'<span class="role '+(s.landlord===0?'':'farmer')+'">'+(s.landlord===0?'地主':'农民')+'</span>':'')+'</strong><span>'+button('clear','清空选择','',selected.size===0)+(s.mode==='dd'?button('auto',auto?'取消托管':'托管',''):'')+'</span></div><div class="hand" data-enabled="'+enabled+'">'+rows.map(ids=>'<div class="hand-row '+(ids.length<=6?'short':'')+'" style="--count:'+Math.max(2,ids.length)+'">'+ids.map((id,i)=>card(id,{hand:true,selected:selected.has(id),i})).join('')+'</div>').join('')+'</div><div class="hand-hint">'+(s.mode==='dd'?(auto?'正在托管 · 随时可以接手':'点选 / 滑选手牌 · 再按出牌'):s.phase==='discard'?'点选要弃掉的牌，也可以一张不弃':realmSuggestedZone!==null?E.realmNames[realmSuggestedZone]+'建议已选 · 再点该界放入':'点空位自动选最优牌 · 也可手动选牌')+'</div></section>';
  }
  const crestPaths=[
    '<path d="m2 19 8-14 8 14H2Zm12-8 2-3 6 11h-4M7 11l3 2 3-2"/>',
    '<path d="M3 18c5-1 6-5 6-8-4 2-6 4-6 8Zm18 0c-5-1-6-5-6-8 4 2 6 4 6 8ZM12 3c-4 5-4 10 0 15 4-5 4-10 0-15ZM5 20h14"/>',
    '<path d="M2 18h20M5 21h14M5 15a7 7 0 0 1 14 0M12 2v3M3 6l2 2m16-2-2 2M1 12h2m18 0h2"/>'
  ];
  function crest(z){return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">'+crestPaths[z]+'</svg>';}
  function zoneHTML(s,z){
    const board=s.boards[0][z],closed=z>=E.activeZones(s),e=E.realmEval(board,z);
    const label=E.realmNames[z],count=board.length+' / '+E.caps[z];
    const slots=board.map(id=>card(id,{zone:z,locked:s.locked[0][z].includes(id)})).join('')+
        Array.from({length:E.caps[z]-board.length},()=>'<span class="slot">+</span>').join('');
    return '<div class="zone '+(closed?'closed':e?'filled':'')+'" data-action="put" data-zone="'+z+'" role="button" tabindex="'+(closed?-1:0)+'" aria-label="'+(closed?label+'尚未开放':e?label+'已满，'+spellLabel(e,z):'点击'+label+'空位获得建议，再点一次放入')+'">'+
      '<div class="zone-info"><strong>'+crest(z)+label+'</strong><small>'+(closed?'':count)+'</small></div>'+
      (closed?'<div class="sealed-realm">第二轮开启</div>':'<div class="zone-cards">'+slots+'</div><span class="zone-power">'+(e?spellLabel(e,z):'')+'</span>')+'</div>';
  }
  function renderRealm(){const s=active;if(s.phase==='result'){renderRealmResult();return;}const disc=s.phase==='discard';
    const ops=[1,2,3].map(p=>'<div class="realm-op seat-'+p+'">'+avatar(p)+'<div class="op-info"><strong>'+people[p]+'</strong><small>累计 '+signed(s.scores[p])+'</small></div><div class="op-board">'+[0,1,2].map(z=>'<div><small>'+E.realmNames[z]+'</small><div class="played-cards">'+Array.from({length:z<E.activeZones(s)?E.caps[z]:0},(_,i)=>card((s.replayRound===s.round?s.boards:s.locked)[p][z][i]??null,{mini:true})).join('')+'</div></div>').join('')+'</div></div>').join('');
    const ready=E.realmReady(s,0),reset=s.resets[0];
    const missing=s.boards[0].slice(0,E.activeZones(s)).reduce((sum,row,z)=>sum+E.caps[z]-row.length,0);
    const movable=s.boards[0].some((row,z)=>row.length>s.locked[0][z].length);
    const headline=disc?'飞升换牌':ready?'阵法已成':reset?reset+' · 十三张重布':s.round===1?'初入凡界':'三界布阵';
    const tip=disc?'凡升灵，灵升仙 · 选牌弃掉后补足 8 张':ready?'锁阵后，四人逐界亮牌比拼':reset?'本轮跳过弃补 · 选 10 张牌重新布阵':s.round===1?'凡界放 2 张，灵界放 3 张': '带「升」的牌已锁定，填满其余空位';
    app.innerHTML='<section class="game realm-game planning'+(ready?' arranged':'')+'">'+gameHeader('斗仙牌','第 '+s.round+' / 4 轮 · '+(disc?'弃牌换新':'暗牌布阵'))+
      '<div class="realm-opponents">'+ops+'</div><div class="realm-instruction"><i class="player-stance" aria-hidden="true"></i><div><h2>'+headline+'</h2><p>'+tip+'</p></div></div>'+
      '<div class="realm-board">'+[0,1,2].map(z=>zoneHTML(s,z)).join('')+'</div><div class="turn-note"><span>我的累计 <b>'+signed(s.scores[0])+'</b></span></div><div class="actionbar">'+(disc?button('discard','保留手牌，补到 8 张','primary'):button('undo-board','撤销','ghost',!s.undo?.length)+button('reset-board','重摆','ghost',!movable)+button('auto-arrange','一键布阵','secondary')+button('commit',ready?'锁阵斗仙':'还差 '+missing+' 张','primary',!ready))+'</div>'+handHTML(s)+'</section>';
  }
  
  function revealState() {
    const game = active,
      result = game.results[game.results.length - 1],
      nz = result.values[0].length,
      end = nz * 9 + 1,
      step = Number.isInteger(game.presentationStep) ? Math.max(0, Math.min(end, game.presentationStep)) : end,
      world = Math.min(nz - 1, Math.floor(step / 9)),
      beat = step % 9,
      actions = ParlorBattle.plan(result, world, game.battleVersion === 1),
      action = step < end - 1 && beat >= 2 ? actions[beat - 2] : null;
    return {
      s: game,
      r: result,
      nz: nz,
      end: end,
      step: step,
      z: world,
      beat: beat,
      ready: step >= end,
      bonus: step === end - 1,
      actions: actions,
      action: action
    };
  }
  function advanceBeat(state) {
    if (state.beat !== 1 && !state.action) return state.step + 1;
    let index = state.beat - 1;
    for (; index < state.actions.length && prefs.myFights && state.actions[index].net[0] === null;) index++;
    return state.z * 9 + (index === state.actions.length ? 8 : index + 2);
  }
  function scoreBreakdown(result) {
    const paid = result.zoneDeltas.reduce((r, l) => r + l[0], 0),
      values = result.zoneDeltas.map(r => r[0]),
      labels = E.realmNames.slice(0, values.length);
    return values.length === 3 && (values.push(result.delta[0] - paid), labels.push("全胜")), '<div class="gains">' + values.map((r, l) => "<span>" + labels[l] + ' <b class="' + (r < 0 ? "minus" : "") + '">' + signed(r) + "</b></span>").join("") + "</div>";
  }
  function renderRealmResult() {
    var Le, Ct, Nt;
    const {
        s: game,
        r: result,
        nz: nz,
        end: end,
        step: step,
        z: world,
        beat: beat,
        ready: ready,
        bonus: bonus,
        actions: actions,
        action: action
      } = revealState(),
      duel = action == null ? void 0 : action.pairs[0],
      multiplier = result.multiplier || E.realmMultiplier(result.round),
      delta = duel ? duel.diffs[world] : 0,
      winner = duel ? delta > 0 ? duel.p : delta < 0 ? duel.q : -1 : -1,
      loser = duel ? delta > 0 ? duel.q : delta < 0 ? duel.p : -1 : -1,
      revealed = ready || bonus || beat >= 1,
      running = [0, 0, 0, 0];
    for (let m = 0; m < world; m++) for (let P = 0; P < 4; P++) running[P] += result.zoneDeltas[m][P];
    if (ready || bonus) result.delta.forEach((m, P) => running[P] = m);else if (beat >= 2) for (let m = 0; m < Math.min(actions.length, beat - 1); m++) actions[m].net.forEach((P, x) => running[x] += P || 0);
    const seats = [0, 1, 2, 3].map(m => {
        var $;
        const P = result.values[m][world],
          x = action ? action.net[m] : null,
          G = ready ? result.delta[m] > 0 ? "proud" : result.delta[m] < -100 ? "surprised" : "" : winner === m ? "proud" : x < 0 && (($ = action.info) == null ? void 0 : $.level) >= 2 ? "surprised" : "";
        return '<div class="reveal-seat seat-' + m + (winner === m ? " winning" : "") + (x < 0 ? " losing" : "") + (x !== null ? " dueling" : "") + '"><div class="reveal-person">' + avatar(m, false, G) + "<div><strong>" + people[m] + (m === 0 ? " · 我的牌" : "") + "</strong><small>累计 " + signed(game.scores[m] - result.delta[m] + running[m]) + '</small></div></div><div class="reveal-hand ' + (result.boards[m][world].length === 5 ? "five " : "") + (revealed ? "" : "flipping") + '">' + cards(result.boards[m][world]) + '</div><div class="power-label">' + (revealed ? "<span>" + P.label + "</span><b>" + P.power + "</b><small>灵力</small>" : "<span>亮牌中</span>") + "</div>" + (x !== null ? '<div class="score-fly ' + (x >= 0 ? "positive" : "negative") + '">' + (x === 0 ? "平分秋色" : signed(x)) + "</div>" : "") + "</div>";
      }).join(""),
      sweep = result.pairs.filter(m => m.sweep !== null),
      title = ready ? result.delta[0] > 0 ? "本轮大捷！" : result.delta[0] === 0 ? "不分伯仲" : "四家比拼已结算" : bonus ? "全胜额外结算" : E.realmNames[world] + " · " + (beat === 0 ? "开阵" : beat === 1 ? "灵力排行" : beat === 8 ? "本界结算" : "灵力对决"),
      desc = ready ? result.resets[0] ? result.resets[0] + (game.round === 4 ? " · 四轮收阵" : " · 下轮重新布阵") : "逐界积分与全胜加成已全部入账" : bonus ? sweep.length ? sweep.map(m => people[m.sweep] + " 全胜 " + people[m.sweep === m.p ? m.q : m.p]).join(" · ") : "本轮没有全胜，按逐界积分结算" : duel ? people[duel.p] + " 对 " + people[duel.q] + " · 第 " + (beat - 1) + " / 6 场" : beat === 8 ? "积分已汇入，准备进入下一界" : "亮牌 → 比灵力 → 积分入账",
      scoreHit = ready ? '<div class="round-score-hit ' + (result.delta[0] >= 0 ? "positive" : "negative") + '"><span>本轮入账</span><b>' + signed(result.delta[0]) + "</b><em>按灵力差结算</em></div>" : '<div class="duel-emblem">' + (duel ? "VS" : bonus ? "胜" : "阵") + "</div>",
      particles = bonus && sweep.length || ready && result.delta[0] > 0 ? rewardParticles(bonus && sweep.length > 1 || ready && result.delta[0] >= 200) : "";
    app.innerHTML = '<section class="game realm-game duel-game ' + (ready ? "result-ready " : "") + (bonus ? "result-bonus" : "") + '">' + gameHeader("斗仙牌", "第 " + game.round + " / 4 轮 · 逐界比拼") + '<div class="realm-progress">' + E.realmNames.slice(0, nz).map((m, P) => '<span class="' + (P === world && !ready && !bonus ? "current" : P < world || ready || bonus ? "done" : "") + '">' + crest(P) + m + "</span>").join("<i>→</i>") + '<i>→</i><span class="' + (ready || bonus ? "current" : "") + '">结算</span><b class="realm-stake">灵力差结算</b></div><div class="duel-arena">' + seats + '<div class="duel-center">' + particles + "<small>ROUND 0" + game.round + "</small><h2>" + title + "</h2>" + scoreHit + "<p>" + desc + '</p><div id="clash-vfx"></div></div>' + (duel ? '<div class="duel-link link-' + duel.p + "-" + duel.q + '"></div>' : "") + '</div><div class="settlement-footer"><div class="live-scores">' + running.map((m, P) => "<span>" + people[P] + '<b class="' + (m < 0 ? "negative" : "") + '">' + signed(m) + "</b></span>").join("") + "<small>本轮" + (ready ? "总分" : "实时积分") + '</small></div><div class="result-actions">' + (ready ? button("replay-reveal", "重播", "ghost") + button("settlement-detail", "明细", "secondary") + button("study-now", "换牌复盘", "study-open") + button("next-round", game.round === 4 ? "最终排名 →" : "飞升下一轮 →", "primary") : button("my-fights", "只看我", "ghost focus-mode", false, 'aria-pressed="' + !!prefs.myFights + '"') + button("pause-reveal", game.presentationPaused ? "继续播放" : "暂停比拼", "ghost") + button("skip-reveal", "跳过动画", "secondary")) + "</div></div></section>";
    if(ready){
      const m = app.querySelector(".duel-center");
      m.querySelector("h2").textContent = "第 " + result.round + " 轮 · " + (result.delta[0] > 0 ? "本轮大捷" : result.delta[0] === 0 ? "平分秋色" : "本轮结算");
      m.querySelector(".round-score-hit em").remove();
      m.querySelector("p").remove();
      m.insertAdjacentHTML("beforeend", scoreBreakdown(result));
      if (result.resets[0]) {
        app.querySelector(".realm-stake").textContent = result.resets[0];
      }
    }
    app.querySelector(".duel-game").dataset.world=world;
    if (!ready && !bonus && beat === 8) {
      const m = window.ParlorFeel.summary(result, world),
        P = document.querySelector(".duel-emblem");
      P.className = "zone-payoff " + (m.net > 0 ? "positive" : "muted-payoff");
      P.innerHTML = "<small>" + E.realmNames[world] + "净积分</small><strong>" + signed(m.net) + "</strong><span>" + (m.streak >= 2 ? m.streak + " 界连胜" : m.net > 0 ? "拿下这一界" : m.net === 0 ? "这一界，平分秋色" : "稳住，继续布阵") + "</span>";
    }
    if (action) {
      let qt = function (ve) {
        m.classList.toggle("contact", ve);
        const Oe = actions.slice(0, beat - 2 + (ve ? 1 : 0)),
          ae = [].concat(...Oe.map(V => V.pairs)).filter(V => V.p === 0 || V.q === 0),
          Xe = ae.filter(V => V.diffs[world] * (V.p === 0 ? 1 : -1) > 0).length,
          re = prefs.myFights && action.net[0] !== null,
          ye = V => re ? V.filter(xe => xe.net[0] !== null).length : V.length;
        rt.classList.toggle("sweep", Xe === 3);
          rt.classList.toggle("just-won", Xe === 3 && ve && action.winner === 0 && !game.presentationPaused && prefs.spells);
          rt.innerHTML = "<div>第 " + ye(actions.slice(0, beat - 1)) + " / " + ye(actions) + ' 招 <span>' + (Xe === 3 ? "本界三胜" : "我的胜场") + '</span></div><div class="battle-chain">' + [1, 2, 3].map(V => {
          const xe = ae.find(Dt => Dt.p === V || Dt.q === V),
            be = xe ? xe.diffs[world] * (xe.p === 0 ? 1 : -1) : null;
          return '<span class="' + (be === null ? "" : be > 0 ? "won" : be < 0 ? "lost" : "draw") + '">' + (be === null ? "·" : be > 0 ? "胜" : be < 0 ? "负" : "平") + " " + people[V] + "</span>";
        }).join("") + "<b>" + Xe + "/3</b></div>";
      };
      const m = app.querySelector(".duel-arena"),
        P = m.querySelector(".duel-center");
      m.classList.add("in-combat");
      const x = action.targets.length,
        G = duelMS(action),
        $ = ParlorBattle.impact(action),
        W = (Le = game.presentationFraction) != null ? Le : game.presentationPaused ? $ : 0,
        he = prefs.spells && prefs.motion ? Math.max(0, G * ($ - W)) : 0;
      if (he && !game.presentationPaused && game.presentationFraction != null) {
        ParlorSound.set(prefs.sound);
        ParlorSound.play(action.info ? "spell-" + action.info.key : "pulse", he / 1e3, world);
      }
      m.dataset.targets = String(x);
      const rt = document.createElement("div");
      if (rt.className = "battle-tally", m.appendChild(rt), qt(!he), m.style.setProperty("--hit", he + "ms"), m.dataset.skill = ((Ct = action.info) == null ? void 0 : Ct.key) || "single", he) {
        let Oe = function (ae) {
          ve.forEach((Xe, re) => {
            const ye = running[re] - (ae ? 0 : action.net[re] || 0);
            Xe.textContent = signed(ye);
            Xe.classList.toggle("negative", ye < 0);
            m.querySelector(".seat-" + re + " .reveal-person small").textContent = "累计 " + signed(game.scores[re] - result.delta[re] + ye);
          });
        };
        const ve = [...app.querySelectorAll(".live-scores b")];
        Oe(false);
        game.presentationPaused || (impactTimer = setTimeout(() => {
          var ae;
          qt(true);
          Oe(true);
          if (action.net[0] !== null && ((ae = action.info) == null ? void 0 : ae.level) >= 2) {
            haptic(x === 3 ? "heavy" : "medium");
          }
        }, he));
      }
      P.querySelector("h2").textContent = E.realmNames[world] + " · " + (x === 3 ? "一击三家" : x === 2 ? "双重攻势" : x ? "灵力交锋" : "平分秋色");
      P.querySelector("p").textContent = x ? result.values[winner][world].label + " → " + action.targets.map(ve => people[ve]).join("、") : people[duel.p] + " · " + people[duel.q];
      P.querySelector(".duel-emblem").textContent = x ? people[winner] + " · 灵光一击" : "灵力相抵";
      ParlorBattle.mount(m, action, world, result.values, G, prefs.motion && prefs.spells, game.presentationPaused && prefs.motion && prefs.spells, game.presentationFraction, game.party);
    }
    if (duel && winner >= 0) {
      const m = result.values[winner][world].label,
        P = window.ParlorFX.spellInfo(m, world),
        x = document.getElementById("clash-vfx");
      if (P) {
        const G = document.querySelector(".duel-center"),
          $ = G.querySelector(".duel-emblem");
        if (G.classList.add("spell-active"), G.dataset.spell = P.key, G.dataset.realm = String(world), $.className = "spell-emblem", $.textContent = people[winner] + " · " + P.name, prefs.motion && prefs.spells && (window.ParlorFX.spell(x, m, [game.id || game.seed, game.round, step, winner].join(":"), game.presentationPaused, 750 / (ParlorBattle.duration(action) * (prefs.speed === 1 ? 1 : .55)), world, game.presentationFraction), x.dataset.fresh === "true")) {
          const W = document.createElement("div");
          W.className = "spell-atmosphere realm-" + world;
          W.setAttribute("aria-hidden", "true");
          W.style.setProperty("--origin-x", ["50%", "12%", "50%", "88%"][winner]);
          W.style.setProperty("--origin-y", ["75%", "45%", "22%", "45%"][winner]);
          W.style.animationDuration = duelMS(action) + "ms";
          W.style.animationDelay = -(game.presentationFraction || 0) * duelMS(action) + "ms";
          document.querySelector(".realm-game").appendChild(W);
        }
      } else if (prefs.spells && prefs.motion && !game.presentationPaused) {
        (Nt = window.ParlorFX) == null || Nt.impact(x);
      }
    }
  }
  function finish(quiet = false) {
    if ((active == null ? void 0 : active.mode) === "dd") {
      ddFinish(quiet);
      return;
    }
    const game = active;
    if (!game) return;
    stopTimers();
    const win = game.scores[0] === Math.max(...game.scores),
      label = "第 " + (1 + game.scores.filter(c => c > game.scores[0]).length) + " 名";
    if(!game.recorded)game.milestone=roster.earn(game,win);
    game.recorded || (history.unshift({
      mode: game.mode,
      lane:H.mode(game),hero:game.party?.[0],day:game.day,
      id: game.id??game.seed,seed:game.seed,
      time: Date.now(),
      difficulty: sessionDifficulty,
      score: game.scores[0],
      win: win,
      label: (game.party?H.characters[game.party[0]].name+' · ':game.day?'同局 · ':'')+label,
      rounds: ParlorStudy.snapshot(game)
    }), history = history.slice(0, 60), history.slice(8).forEach(c => {
      delete c.rounds;
    }), game.recorded = true, persist());
    const title = label,
      standings = people.map((c, h) => ({
        name: c,
        p: h,
        score: game.scores[h]
      })).sort((c, h) => h.score - c.score),
      details = standings.map(({
        name: c,
        p: h,
        score: w
      }) => '<div class="podium-row ' + (h === 0 ? "self" : "") + '"><i>' + (1 + game.scores.filter(X => X > w).length) + "</i>" + avatar(h, false, w === standings[0].score ? "proud" : "") + "<span>" + c + "</span><b>" + signed(w) + "</b></div>").join(""),
      controls = '<div class="btnrow">' + button("finish-home", "回小馆", "secondary") + (!game.day&&prefs.journey.lastRetry!==H.today()?button("hero-retry","今日重打","secondary",false,'aria-label="每日一次，同牌重打，成绩照常计入"'):"") + button("again", game.day?"再次挑战":"再来一局", "primary") + "</div>",
      total = '<div class="finisher"><i style="--champion:'+standings[0].p+'"></i><div><strong>本局魁首　'+standings[0].name+'</strong><p class="victor-say">四轮比拼，胜负已定</p></div></div><div class="victory"><h2>' + title + '</h2><div class="result-number">' + signed(game.scores[0]) + "</div><small>四轮总积分</small></div>";
    modal("本局小记", '<div class="results-grid"><div class="podium">' + details + Jade.review(game.results,button,signed) + '</div><div class="medals">' + total + publishPanel() + socialControls(true) + controls + "</div></div>", "finish");
    if(game.milestone)overlay.querySelector(".modal-head h2").textContent="本局小记　·　"+game.milestone;
    if(game.party)roster.fighter(overlay.querySelector(".finisher i"),game.party[standings[0].p]);
    if (!quiet) {
      sound(win ? "win" : "deal");
      voice(game.scores.indexOf(Math.max(...game.scores)), "win", .08);
    }
  }
  function afterAction() {
    left = 25;
    selected.clear();
    realmSuggestedZone = null;
    persist();
    if (active.phase === "over") {
      render();
      finish();
    } else {
      render();
      animateCards();
    }
  }
  function start(opts={}) {
    var e;
    stopTimers();
    const id=Math.max(Date.now(),(history[0]?.id??0)+1);
    active=E.newRealm(opts.day?H.dailySeed(opts.day):opts.seed??(id>>>0));
    active.id=id;
    if(opts.day)active.day=opts.day;
    H.init(active,opts.hero);
    sessionDifficulty=opts.level??prefs.difficulty;
    realmSuggestedZone = null;
    selected.clear();
    view = "game";
    closeModal();
    persist();
    render();
    sound("deal");
    if (prefs.motion) {
      const hand=app.querySelector('.hand');
      hand.classList.add('deal-in');
      hand.addEventListener('pointerdown',()=>hand.classList.remove('deal-in'),{once:true,passive:true});
    }
  }
  function schedule() {
    clearInterval(clockTimer);clearTimeout(timer);
    if (view !== "game" || !active || modalKind || document.hidden || busy) return;
    const game = active;
    if (game.mode === "realm") {
      if (game.phase === "result") {
        const t = revealState();
        if (t.ready || game.presentationPaused) return;
        const s = beatLength(t),
          a = game.presentationFraction || 0;
        beatClock = {
          game: game,
          step: t.step,
          start: performance.now() - s * a,
          ms: s
        };
        timer = setTimeout(() => {
          delete game.presentationFraction;
          game.presentationStep = advanceBeat(t);
          persist();
          render();
          const r = revealState();
          if (r.bonus) {
            if (r.r.pairs.some(l => l.sweep !== null)) {
              const l = r.r.pairs.find(f => f.sweep !== null),
                u = r.r.multiplier || E.realmMultiplier(r.r.round);
              sound("ascend");
              burst(r.r.resets[0] || "三界全胜", "三界全胜 · 对该对手再结算一次");
              voice(l.sweep, "sweep", .18);
            } else sound("score");
          } else if (r.ready) {
            const l = r.r.multiplier || E.realmMultiplier(r.r.round),
              u = r.r.delta[0] > 0 && (l >= 3 || r.r.delta[0] >= 200);
            sound(u ? "surge" : r.r.delta[0] >= 0 ? "win" : "lose");
            if (u) {
              haptic("heavy");
            }
            r.r.pairs.some(f => f.sweep !== null) || voice(r.r.delta.indexOf(Math.max(...r.r.delta)), "win", .08);
          } else if (r.beat === 8) {
            const l = window.ParlorFeel.summary(r.r, r.z);
            sound(l.net > 0 ? "score" + Math.min(3, l.streak) : l.net < 0 ? "pass" : "score");
            if (l.streak >= 2) {
              haptic("medium");
            }
          } else realmDuelCue(r);
        }, s * (1 - a));
      }
      return;
    }
    if (game.phase !== "over") {
      if (game.phase === "redeal") {
        timer = setTimeout(() => {
          active = E.newDD(game.seed + 271 >>> 0);
          active.difficulty = sessionDifficulty;
          afterAction();
          sound("deal");
        }, 900);
        return;
      }
      if (game.phase === "double" && auto) {
        timer = setTimeout(() => {
          E.doubleDD(game, false, sessionDifficulty);
          afterAction();
        }, 400);
        return;
      }
      if (["bid", "play"].includes(game.phase)) {
        if (game.turn !== 0 || auto) {
          timer = setTimeout(() => {
            if (active === game) try {
              const t = game.turn;
              if (game.phase === "bid") {
                const s = game.candidate === null ? 10 : 15,
                  a = E.strength(game.hands[t]) >= s + (sessionDifficulty === 0 ? 2 : 0);
                E.bid(game, t, a);
                sound("tap");
                voice(t, a ? "bid_yes" : "bid_no");
              } else {
                const s = E.aiMove(E.ddView(game, t), sessionDifficulty);
                doPlay(t, s);
              }
              afterAction();
            } catch (t) {
              toast("牌友稍等：" + t.message);
            }
          }, prefs.speed === 1 ? 950 : 250);
        } else {
          lastTick = Date.now();
          clockTimer = setInterval(() => {
            if (document.hidden || modalKind) return;
            const t = Date.now(),
              s = Math.floor((t - lastTick) / 1e3);
            if (!s) return;
            left = Math.max(0, left - s);
            lastTick = t;
            const a = document.getElementById("countdown");
            if (a) {
              a.textContent = left;
            }
            if (left === 0) {
              if (game.phase === "bid") {
                E.bid(game, 0, false);
              } else {
                doPlay(0, E.aiMove(E.ddView(game, 0), sessionDifficulty));
              }
              toast("超时，已为你完成这一步");
              afterAction();
            }
          }, 250);
        }
      }
    }
  }
  function updateSelection() {
    if (document.querySelectorAll(".hand [data-card]").forEach(e => {
      const t = selected.has(Number(e.dataset.card));
      e.classList.toggle("selected", t);
      e.setAttribute("aria-pressed", String(t));
    }), document.querySelectorAll('[data-action="clear"]').forEach(e => e.disabled = selected.size === 0), active.mode === "dd") {
      const e = document.querySelector('[data-action="play"]');
      if (e) {
        e.disabled = !E.beats(E.classify([...selected], active.last && active.last.combo), active.last && active.last.combo);
        e.textContent = "出牌" + (selected.size ? " " + selected.size : "");
      }
    } else {
      updatePreview();
      const e = document.querySelector('[data-action="discard"]');
      if (e) {
        e.textContent = selected.size ? "弃 " + selected.size + " 张，补到 8 张" : "保留手牌，补到 8 张";
      }
    }
  }
  function selectCard(id, on) {
    realmSuggestedZone = null;
    if (on === void 0) {
      on = !selected.has(id);
    }
    if (on) {
      selected.add(id);
    } else {
      selected.delete(id);
    }
    updateSelection();
  }
  function leave() {
    modal("歇一会儿？", "<p>" + esc(store.notice() || "这局会留在当前设备，回来后可以继续。") + '</p><div class="btnrow">' + button("pause-home", "回小馆", "secondary") + button("close", "继续打牌", "primary") + "</div>", "pause");
  }
  function showLog() {
    if (active.mode === "dd") modal("这一局的出牌", active.log.length ? active.log.slice().reverse().map(e => '<div class="log-entry"><span>' + (e.player === null ? "牌桌" : people[e.player]) + " · " + esc(e.text) + '</span><div class="played-cards">' + cards(e.cards) + "</div></div>").join("") : "<p>还没有出牌记录。</p>", "log");else {
      const e = active.phase === "result" && !revealState().ready ? active.results.slice(0, -1) : active.results;
      modal("修行小记", roster.log(active,e.length)+(e.length ? e.map(t => '<div class="result-detail"><span>第 ' + t.round + " 轮</span><b>" + signed(t.delta[0]) + " 分</b></div>").join("") : "<p>本轮比拼尚未结束。</p>") + '<p class="pause-note">这里只展示已完成比拼的轮次，不提前透露当前结算。</p>', "log");
    }
  }
  function settlementDetail() {
    const e = active.results[active.results.length - 1],
      t = e.multiplier || E.realmMultiplier(e.round);
    modal("这一轮怎么算", '<div class="result-detail"><span>第 ' + e.round + " 轮计分</span><strong>灵力差</strong></div>" + e.pairs.filter(s => s.p === 0 || s.q === 0).map(s => {
      const a = s.p === 0 ? 1 : -1,
        r = s.p === 0 ? s.q : s.p;
      return '<div class="rule-block"><h3>你 × ' + people[r] + "</h3>" + s.diffs.map((l, u) => '<div class="result-detail"><span>' + E.realmNames[u] + "（已乘 ×" + t + "）</span><b>" + signed(l * a) + "</b></div>").join("") + '<div class="result-detail"><span>全胜额外结算</span><b>' + signed(s.sweep === null ? 0 : s.bonus * (s.sweep === 0 ? 1 : -1)) + '</b></div><div class="result-detail"><span>本轮净积分</span><b>' + signed(s.total * a) + "</b></div></div>";
    }).join(""), "settlement");
  }
  function finalReview() {
    const e = active;
    if (e.mode === "realm") {
      openStudy(ParlorStudy.snapshot(e), "finish");
      return;
    }
    const t = e.hands.map((s, a) => '<div class="final-board">' + people[a] + '的剩余手牌<div class="played-cards">' + (s.length ? cards(s) : "已经出完") + "</div><small>总共出牌 " + e.playCounts[a] + " 次 · " + (e.doubles[a] === 2 ? "已加倍" : "未加倍") + "</small></div>").join("");
    modal("牌局回看", t + button("back-result", "返回结算", "primary wide"), "review");
  }
  let study = null;
  function openStudy(rounds, origin, index = rounds.length - 1) {
    const lab = ParlorStudy.create(E, rounds[index]);
    study = {
      rounds: rounds,
      index: index,
      origin: origin,
      lab: lab
    };
    modal("换牌复盘", '<section class="study"></section>', "study");
    drawStudy();
  }
  function drawStudy() {
    const {
        rounds: e,
        index: t,
        lab: s
      } = study,
      {
        base: a,
        rows: r,
        trial: l,
        names: u,
        locked: f,
        pick: p,
        last: y,
        note: c
      } = s.view(),
      h = l.total - a.total,
      w = B => '<b class="' + (B > 0 ? "gain" : B < 0 ? "loss" : "equal") + '">' + signed(B) + "</b>",
      X = e.map((B, M) => button("study-round", "第 " + B.round + " 轮", t === M ? "chosen" : "", false, 'data-index="' + M + '"')).join(""),
      D = r.map((B, M) => {
        const me = l.values[M];
        return '<div class="study-row '+(me?'veil-'+M:'reserve')+'"><div><strong>' + (me?crest(M):Jade.icon('book')) + u[M] + "</strong><small>" + (me ? me.label : "未上阵") + '</small></div><div class="study-cards">' + B.map((ne, Te) => {
          const He = f.includes(ne),
            ze = (p == null ? void 0 : p.z) === M && p.i === Te,
            at = y.some(Le => Le.z === M && Le.i === Te);
          return button("study-pick", card(ne, {
            locked: He
          }), ze ? "picked" : at ? "exchanged" : "", He, 'data-row="' + M + '" data-slot="' + Te + '" aria-pressed="' + ze + '"');
        }).join("") + "</div>" + (me ? "<b>" + me.power + "<small>灵力</small></b>" : "") + "</div>";
      }).join(""),
      fe = a.net.map((B, M) => '<div class="veil-'+M+'"><span>' + u[M] + "</span>" + w(B) + w(l.net[M]) + "</div>").join("");
    overlay.querySelector(".study").innerHTML = '<div class="study-tabs jade-tabs">' + X + '<small>对手牌阵固定 · 仅试算本轮，不影响战绩</small></div><div class="study-main"><div class="study-hand">' + D + '<div class="study-note" aria-live="polite">' + esc(c) + '</div></div><div class="study-result"><div class="study-diff"><small>比实战</small>' + (h ? w(h) : "<b>持平</b>") + '</div><div class="study-table"><div><span>净积分</span><span>实战</span><span>试算</span></div>' + fe + "<div><span>全胜加分</span>" + w(a.bonus) + w(l.bonus) + "</div><div><span>本轮合计</span>" + w(a.total) + w(l.total) + '</div></div><div class="study-tools">' + button("study-reset", "还原", "ghost") + button("study-suggest", "试试换一对", "primary") + "</div></div></div>";
  }
  function closeStudy() {
    const e = study.origin;
    study = null;
    if (e === "finish") {
      finish(true);
    } else {
      closeModal();
    }
  }
  function studyAction(command, el) {
    if(command==='study-round-end'&&modalKind==='finish'&&active?.mode==='realm'){
      openStudy(ParlorStudy.snapshot(active),'finish',Number(el.dataset.index));return;
    }
    if (command === "study-now" && (active == null ? void 0 : active.phase) === "result" && revealState().ready) {
      openStudy(ParlorStudy.snapshot(active), "round");
      return;
    }
    if (command === "study-history" && view === "records") {
      openStudy(history[Number(el.dataset.index)].rounds, "history");
      return;
    }
    if (!(!study || modalKind !== "study")) {
      if (command === "study-round") {
        openStudy(study.rounds, study.origin, Number(el.dataset.index));
        return;
      }
      if (command === "study-pick") {
        study.lab.select(Number(el.dataset.row), Number(el.dataset.slot));
      }
      if (command === "study-suggest") {
        study.lab.suggest();
      }
      if (command === "study-reset") {
        study.lab.reset();
      }
      drawStudy();
      sound("tap");
    }
  }
  async function action(command, el) {
    var s, a, r, l, u, f, p, y;
    if (!busy) try {
      if(command.startsWith("hero-")||command==="close"&&modalKind==="trade")return await roster.action(command,el);
      if (command === "close" && modalKind === "study") {
        closeStudy();
        return;
      }
      if (command.startsWith("study-")) {
        studyAction(command, el);
        return;
      }
      if (command === "undo-board") {
        undoBoard();
        return;
      }
      if (command === "motion" && reducedMotion.matches) {
        toast("系统已开启减少动态效果，保留文字与声音提示");
        return;
      }
      if (command === "spells") {
        prefs.spells = !prefs.spells;
        window.ParlorFX.stop();
        persist();
        settings();
        return;
      }
      if (["share-result", "comment-result"].includes(command)) {
        await socialAction(command, el);
        return;
      }
      if (command === "haptics") {
        prefs.haptics = !prefs.haptics;
        persist();
        settings();
        if (prefs.haptics) {
          haptic("medium");
        }
        return;
      }
      if (["lobby", "records", "rules"].includes(command)) {
        view = command;
        render();
        return;
      }
      if (command === "intro-dd") {
        ddIntro();
        return;
      }
      if (command === "resume-dd") {
        if (ddSlot) {
          openDD(true);
        }
        return;
      }
      if (command === "dd-records" || command === "realm-records") {
        renderRecords(command === "dd-records");
        return;
      }
      if (command === "intro-realm") {
        ParlorFX.preloadSpells();
        intro("realm");
        return;
      }
      if (command === "reward-author") {
        await reward();
        return;
      }
      if(command==="rule-page"){Jade.changeGuide(el);return;}
      if (command === "publish-score") {
        await publishScore();
        return;
      }
      if (command === "ranks" || command === "rank-period" || command === "rank-board") {
        if(command==="ranks"&&modalKind==="finish")board=active.party?3:active.day?5:1;
        if (command === "rank-board") {
          board = Number(el.dataset.value);
        }
        if (command === "rank-period") {
          period = el.dataset.value;
        }
        await openRanks();
        return;
      }
      if (command === "close" && modalKind === "rank-result") {
        finish(true);
        return;
      }
      if(command==="close"&&modalKind==="intro-rules"){intro('realm');return;}
      if (command === "close") {
        if (modalKind === "finish" || modalKind === "review") {
          goHome(false);
          return;
        }
        closeModal();
        render();
        return;
      }
      if (command === "difficulty") {
        prefs.difficulty = Number(el.dataset.value);
        persist();
        intro(introMode);
        return;
      }
      if (command === "settings") {
        settings();
        return;
      }
      if (command === "sound" || command === "voice" || command === "motion") {
        prefs[command] = !prefs[command];
        window.ParlorSound.set(prefs.sound);
        (s = window.ParlorVoice) == null || s.set(prefs.voice);
        prefs.motion || (a = window.ParlorFX) == null || a.stop();
        persist();
        settings();
        return;
      }
      if (command === "speed") {
        prefs.speed = prefs.speed === 1 ? 2 : 1;
        persist();
        settings();
        return;
      }
      if (command === "intro-help" || command === "game-help") {
        modal("玩法说明", (command === "intro-help" ? introMode : active.mode) === "dd" ? ddRules() : rulesHTML(), command==="intro-help"&&overlay.querySelector(".gate")?"intro-rules":"rules");
        return;
      }
      if (command === "start") {
        if (introMode === "dd") {
          openDD(false);
        } else {
          start();
        }
        return;
      }
      if (command === "again") {
        if (active.mode === "dd") {
          openDD(false);
        } else {
          roster.again(active);
        }
        return;
      }
      if (command === "resume") {
        if (!active) return;
        view = "game";
        render();
        return;
      }
      if (command === "leave") {
        leave();
        return;
      }
      if (command === "pause-home" || command === "finish-home") {
        goHome(command === "pause-home");
        return;
      }
      if (command === "game-log") {
        showLog();
        return;
      }
      if (command === "settlement-detail") {
        settlementDetail();
        return;
      }
      if (command === "final-review") {
        finalReview();
        return;
      }
      if (command === "back-result") {
        finish(true);
        return;
      }
      if (!active || view !== "game") return;
      if (command === "clear") {
        selected.clear();
        realmSuggestedZone = null;
        updateSelection();
        return;
      }
      if (command === "auto") {
        auto = !auto;
        selected.clear();
        render();
        return;
      }
      if (command === "bid-yes" || command === "bid-no") {
        const c = command === "bid-yes";
        E.bid(active, 0, c);
        sound();
        voice(0, c ? "bid_yes" : "bid_no");
        afterAction();
        return;
      }
      if (command === "double-yes" || command === "double-no") {
        E.doubleDD(active, command === "double-yes", sessionDifficulty);
        afterAction();
        return;
      }
      if (command === "redeal") {
        active = E.newDD(active.seed + 271 >>> 0);
        active.difficulty = sessionDifficulty;
        afterAction();
        return;
      }
      if (command === "play" || command === "pass") {
        doPlay(0, command === "pass" ? [] : [...selected]);
        afterAction();
        return;
      }
      if (command === "hint") {
        const c = active.last && active.last.combo,
          h = hintMoves(active.hands[0], c);
        if (!h.length) {
          doPlay(0, []);
          afterAction();
          toast("没有能管住的牌，已自动不出");
          return;
        }
        const w = [...selected].sort((D, fe) => D - fe).join(","),
          X = h.findIndex(D => D.cards.slice().sort((fe, B) => fe - B).join(",") === w);
        selected = new Set(h[(X + 1) % h.length].cards);
        updateSelection();
        return;
      }
      if (command === "put") {
        const c = Number(el.dataset.zone);
        if (!selected.size || realmSuggestedZone !== null && realmSuggestedZone !== c) {
          suggestRealmZone(c);
          return;
        }
        rememberCards([...selected], ".hand");
        editBoard(() => E.put(active, 0, [...selected], c));
        const h = active.boards[0][c].length === E.caps[c];
        afterAction();
        sound(h ? "seal" : "place");
        if (prefs.motion) {
          window.ParlorFeel.land(document.querySelector('.zone[data-zone="' + c + '"]'), h);
        }
        if (h) {
          haptic("medium");
        }
        return;
      }
      if (command === "take") {
        if (active.phase !== "arrange") return;
        editBoard(() => {
          if (!E.take(active, 0, Number(el.dataset.cardId), Number(el.dataset.zone))) throw Error("飞升牌已锁定，补牌形成新牌型");
        });
        afterAction();
        return;
      }
      if (command === "reset-board") {
        editBoard(() => E.clearBoard(active, 0));
        afterAction();
        return;
      }
      if (command === "auto-arrange") {
        busy = true;
        toast("正在帮你算一手…");
        await new Promise(c => setTimeout(c, 40));
        try {
          rememberCards(active.hands[0], ".hand");
          editBoard(() => E.autoArrange(active, 0, sessionDifficulty));
        } finally {
          busy = false;
          hideToast();
        }
        afterAction();
        sound("deal");
        return;
      }
      if (command === "commit") {
        if (!E.realmReady(active, 0)) {
          toast("请填满所有开放区域");
          return;
        }
        busy = true;
        stopTimers();
        el.disabled = true;
        el.textContent = "牌友锁阵中…";
        await new Promise(h => setTimeout(h, 60));
        try {
          H.commit(active,sessionDifficulty);
          const h = active.results[active.results.length - 1];
          h.reserve = active.hands[0].slice();
          h.lockedCards = [].concat(...active.locked[0]);
          delete active.undo;
        } finally {
          busy = false;
        }
        const c = active.round % 2 ? 1 : 2;
        active.battleVersion = 1;
        delete active.presentationFraction;
        active.presentationStep = 0;
        active.presentationPaused = false;
        afterAction();
        sound("flip");
        voice(c, "realm", .08);
        return;
      }
      if (command === "skip-reveal") {
        delete active.presentationFraction;
        active.presentationStep = revealState().end;
        active.presentationPaused = false;
        window.ParlorSound.stop();
        (r = window.ParlorVoice) == null || r.stop();
        (l = window.ParlorFX) == null || l.stop();
        persist();
        render();
        return;
      }
      if (command === "my-fights") {
        prefs.myFights = !prefs.myFights;
        el.setAttribute("aria-pressed", String(prefs.myFights));
        persist();
        toast(prefs.myFights ? "从下一招起，只看你参与的对决" : "从下一招起，播放全部对决");
        return;
      }
      if (command === "pause-reveal") {
        active.presentationPaused || saveBeat();
        active.presentationPaused = !active.presentationPaused;
        window.ParlorSound.stop();
        (u = window.ParlorVoice) == null || u.stop();
        (f = window.ParlorFX) == null || f.stop();
        persist();
        render();
        return;
      }
      if (command === "replay-reveal") {
        (p = window.ParlorVoice) == null || p.stop();
        window.ParlorSound.stop();
        active.battleVersion = 1;
        delete active.presentationFraction;
        active.presentationStep = 0;
        active.presentationPaused = false;
        persist();
        render();
        sound("flip");
        return;
      }
      if (command === "next-round") {
        if ((y = window.ParlorVoice) == null || y.stop(), window.ParlorSound.stop(), E.ascend(active), active.phase !== "over") {
          const c = active.resets[0],
            h = E.realmMultiplier(active.round);
          if (c) {
            E.discardRealm(active, [[], ...[1, 2, 3].map(w => E.aiDiscard(active, w))]);
          }
          burst(c || "飞升", c ? "13 张牌已收回 · 直接重布三界" : "第 " + active.round + " 轮 · 先弃后补");
          sound("ascend");
          voice(0, "ascend", .05);
        }
        afterAction();
        return;
      }
      if (command === "discard") {
        E.discardRealm(active, [[...selected], ...[1, 2, 3].map(c => E.aiDiscard(active, c))]);
        afterAction();
        sound("deal");
        return;
      }
    } catch (c) {
      busy = false;
      toast(c.message || "这一步暂时没有完成");
      if (active && view === "game" && !modalKind) {
        render();
      }
    }
  }
  document.addEventListener("click", e => {
    const t = e.target.closest("[data-action]");
    if (t && !t.disabled) {
      action(t.dataset.action, t);
      return;
    }
    const s = e.target.closest(".hand [data-card]");
    if (s && e.detail === 0 && s.closest(".hand").dataset.enabled === "true") {
      selectCard(Number(s.dataset.card));
    }
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && modalKind) {
      action("close");
      return;
    }
    if (modalKind || e.target.closest("button")) return;
    const t = e.target.closest(".zone");
    if (t && (e.key === "Enter" || e.key === " ")) {
      e.preventDefault();
      action("put", t);
    }
  });
  document.addEventListener("pointerdown", e => {
    const t = e.target.closest(".hand [data-card]");
    if (!t || t.closest(".hand").dataset.enabled !== "true" || modalKind || busy) return;
    const s = Number(t.dataset.card),
      a = !selected.has(s);
    gesture = {
      pointer: e.pointerId,
      on: a,
      ids: new Set([s]),
      last: t
    };
    selectCard(s, a);
    sound();
  });
  document.addEventListener("pointermove", e => {
    var a;
    if (!gesture || gesture.pointer !== e.pointerId) return;
    const t = (a = document.elementFromPoint(e.clientX, e.clientY)) == null ? void 0 : a.closest(".hand [data-card]");
    if (!t) return;
    const s = Number(t.dataset.card);
    gesture.ids.has(s) || (gesture.ids.add(s), selectCard(s, gesture.on));
  });
  document.addEventListener("pointerdown", e => {
    const t = e.target.closest("button:not(:disabled),.zone:not(.closed)");
    if (t) {
      haptic(t.dataset.action === "commit" ? "medium" : "light");
    }
  }, {
    passive: true
  });
  document.addEventListener("pointerup", () => {
    gesture = null;
  });
  document.addEventListener("pointercancel", () => {
    gesture = null;
  });
  document.addEventListener("visibilitychange", () => {
    var e;
    if (document.hidden) {
      saveBeat();
      stopTimers();
      window.ParlorSound.stop();
      persist();
      (e = window.ParlorVoice) == null || e.stop();
    } else {
      if (view === "game" && (active == null ? void 0 : active.phase) === "result" && !modalKind) {
        render();
      } else {
        schedule();
      }
    }
  });
  document.addEventListener("pointerdown", () => {
    if(view==="game"&&active?.mode==="realm"&&document.querySelector("#fx .fx-screen"))ParlorFX.stop();
    if (prefs.sound || prefs.voice) {
      window.ParlorSound.unlock();
    }
  }, {
    passive: true
  });
  window.addEventListener("pagehide", () => {
    saveBeat();
    persist();
  });
  if (active?.mode==="realm" && active.resets?.[0]) try {
    if (active.phase === "discard") E.discardRealm(active, [[], ...[1, 2, 3].map(e => E.aiDiscard(active, e))]);else if (active.phase === "arrange") {
      let e = active.hands[0].length + [].concat(...active.boards[0]).length;
      for (; e < 13 && active.stock.length;) {
        active.hands[0].push(active.stock.pop());
        e++;
      }
      active.hands[0] = E.sortRealm(active.hands[0]);
    }
    persist();
  } catch (e) {
    active = null;
  }
  render();
})();
