(function () {
  'use strict';
  const E=window.Parlor,app=document.getElementById('app'),overlay=document.getElementById('overlay');
  const Jade=window.ParlorJade;
  Jade.watch(app,overlay);
  const people=['你','阿岚','老陆','青禾'],difficultyNames=['轻松','标准','高手'];
  const store=window.ParlorSave,saved=store.load();
  store.onStatus(message=>{
    const notice=app.querySelector('.save-note');if(notice)notice.textContent=message;
    if(message)toast(message);
  });
  const reducedMotion=window.matchMedia?.('(prefers-reduced-motion: reduce)')||{matches:false};
  const prefs=Object.assign({sound:true,voice:true,haptics:true,spells:true,motion:true,speed:1,difficulty:1},saved&&saved.prefs||{});
  if(reducedMotion.matches)prefs.motion=false;
  let history=Array.isArray(saved&&saved.history)?saved.history.filter(x=>x?.mode==="realm").slice(0,60):[],active=saved&&saved.active||null,sessionDifficulty=saved&&Number.isInteger(saved.sessionDifficulty)?saved.sessionDifficulty:prefs.difficulty;
  let view='lobby',selected=new Set(),realmSuggestedZone=null,timer=null,modalKind='',revealCount=3,toastTimer,fxTimer,gesture=null,busy=false,flights=[];
  if(active&&(active.mode!=='realm'||!Array.isArray(active.hands)))active=null;
  if(active&&active.phase==='over')active=null;
  if(active&&active.mode==='realm')active.results.forEach(r=>{if(!r.multiplier)r.multiplier=1;});
  const host = window.ParlorPlatform;
  // Count only foreground time. A completed match in a pre-ad save marks a returning player.
  const introLimit=60000;
  let introMs=Number.isFinite(saved?.introMs)?Math.max(0,saved.introMs):history.length?introLimit:0;
  let visibleFrom=document.hidden?null:performance.now();
  const foregroundMs=()=>Math.min(introLimit,introMs+(visibleFrom===null?0:Math.max(0,performance.now()-visibleFrom)));
  const supportsAds=()=>window.DouxianConfig.ads&&typeof window.tap?.createRewardedVideoAd==='function'&&!store.notice();
  const canOfferVideo=()=>supportsAds()&&visibleFrom!==null&&!document.hidden&&history.length>0&&foregroundMs()>=introLimit;
  // Tickets reference the finished match. Several matches may share one shuffled deck.
  const tickets=saved?.tickets||[];
  function persist(){
    return store.save({v:1,prefs,history,active:active?.phase==='over'?null:active,sessionDifficulty,tickets,introMs:foregroundMs()});
  }
  const track=(name,data)=>host.track(name,data,prefs.analytics===true);
  function analyticsControl(){
    if(!host.hasAnalytics())return '';
    return '<div class="settings-row"><span>可选体验统计<small>允许 TapDB 统计开局、轮次、完局和广告</small></span>'+button('analytics',prefs.analytics?'开':'关','toggle '+(prefs.analytics?'on':''))+'</div>';
  }
  function goHome(keep){
    stopTimers();ParlorVoice.stop();ParlorSound.stop();hideToast();
    if(!keep)active=null;
    selected.clear();realmSuggestedZone=null;view='lobby';persist();closeModal();render();
  }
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




  function haptic(type){if(prefs.haptics)window.ParlorPlatform.haptic(type);}
  function card(id,options={}){
    const back=id===null,red=!back&&(id%4===1||id%4===3);
    const classes=['playing-card',red?'red':'',back?'back':'',options.mini?'mini':'',options.locked?'locked':'',options.selected?'selected':''].filter(Boolean).join(' ');
    const interactive=options.hand||options.zone!==undefined;
    const attrs=options.hand?' data-card="'+id+'" aria-pressed="'+!!options.selected+'"':options.zone!==undefined?' data-action="take" data-card-id="'+id+'" data-zone="'+options.zone+'"':'';
    const label=back?'未公开的牌':E.suits[id%4]+E.face(id);
    return '<'+(interactive?'button type="button"':'span')+' class="'+classes+'" data-visual-card="'+id+'" '+attrs+' aria-label="'+label+(options.locked?'，飞升牌已锁定':'')+'" style="--i:'+(options.i||0)+'">'+(back?'':'<span class="card-corner">'+E.face(id)+'<i>'+E.suits[id%4]+'</i></span><span class="pip-center">'+E.suits[id%4]+'</span>')+'</'+(interactive?'button':'span')+'>';
  }
  function cards(ids,mini=false){return ids.map((id,i)=>card(id,{mini,i})).join('');}
  function toast(text){const el=document.getElementById('toast');el.textContent=text;el.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('show'),2300);}
  function hideToast(){clearTimeout(toastTimer);document.getElementById('toast').classList.remove('show');}
  function rememberCards(ids,source){if(!prefs.motion)return;flights=ids.map(id=>{const el=document.querySelector(source+' [data-visual-card="'+id+'"]')||document.querySelector(source);if(!el)return null;const r=el.getBoundingClientRect();return {id,x:r.left,y:r.top,width:r.width};}).filter(Boolean);}
  function animateCards(){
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
  function stopTimers(){beatClock=null;clearTimeout(timer);clearTimeout(impactTimer);timer=null;}
  function topbar(){return '<header class="topbar"><button class="brand" data-action="lobby"><span class="seal">牌<br>馆</span><span><strong>牌局小馆</strong></span></button>'+button('settings',Jade.icon('settings'),'iconbtn',false,'aria-label="设置"')+'</header>';}
  function nav(){return '<nav class="nav" aria-label="主导航">'+[['lobby','home','小馆'],['records','scroll','战绩'],['rules','book','玩法']].map(([a,i,t])=>button(a,Jade.icon(i)+t,view===a?'active':'')).join('')+'</nav>';}
  const rank=window.ParlorRank;
  function rankEntry(){
    return button('ranks',Jade.icon('peak')+(rank.enabled()?'排行榜':'本机榜'),'rank-entry');
  }
  function openRanks(board='single',lane='classic'){
    const entries=H.group(history,lane),windows=rank.windows(entries,board);
    const modes=['classic','magic'].map(key=>button('rank-board',key==='magic'?'仙法':'经典',lane===key?'primary':'secondary',false,'data-lane="'+key+'" data-board="'+board+'"')).join('');
    const best=windows.sort((a,b)=>b.score-a.score).slice(0,10);
    const tabs=['single','average'].map(key=>button('rank-board',key==='single'?'单局最高':'五局均分',board===key?'primary':'secondary',false,'data-lane="'+lane+'" data-board="'+key+'"')).join('');
    const rows=best.map((r,i)=>'<div class="ladder-row"><b>'+(i+1)+'</b><span>'+new Date(r.time).toLocaleDateString('zh-CN')+' · '+esc(r.label)+'</span><strong>'+signed(r.score)+'</strong></div>').join('');
    const remote=rank.enabled(board,lane)?button('tap-board','查看 TapTap 榜','secondary',false,'data-lane="'+lane+'" data-board="'+board+'"'):'';
    modal('本机排行榜','<div class="board-actions">'+modes+tabs+remote+'</div><p>从最近 60 局中选取本模式战绩（含再战），按'+(board==='single'?'本局积分':'连续五局的平均积分')+'列出前十。</p><div class="rank-scroll">'+(rows||'<p>再完成 '+(board==='single'?1:5-entries.length)+' 局即可上榜</p>')+'</div>','ranks');
  }
  function ticketEntry(){
    return tickets.length?button('tickets','再战券 <b>'+tickets.length+'</b>','ticket-entry'):'';
  }
  function openTickets(){
    const rows=tickets.map(t=>{
      const time=new Date(t.time).toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'});
      return '<div class="ticket-row"><span>'+time+'　·　'+difficultyNames[t.difficulty]+'局'+(H.valid(t.hero)?' · '+H.characters[t.hero].name:'')+'</span><strong>上次 '+signed(t.score)+'</strong>'+
        button('use-ticket','用券再战','primary',false,'data-source="'+t.source+'"')+'</div>';
    }).join('');
    modal('我的再战券','<p>每张券可重打一次，牌序和难度不变。两局都计入战绩和排名。</p><div class="ticket-list">'+rows+'</div>','tickets');
  }
  function redeem(source,confirmed){
    const ticket=tickets.find(t=>t.source===source);
    if(!ticket)return;
    if(modalKind==='finish'){
      if(active?.id!==source||active.phase!=='over')return;
    }else if(view==='lobby'&&modalKind===(confirmed?'replace-match':'tickets')){
      if(active&&!confirmed){
        modal('替换当前进度','<p>还有一局进行到第 '+active.round+' 轮。使用再战券会结束未完成的牌局，已完成的成绩都会保留。</p><div class="btnrow">'+
          button('back-to-tickets','暂不用券')+button('confirm-ticket','放弃进度并再战','primary',false,'data-source="'+source+'"')+'</div>','replace-match');
        return;
      }
    }else return;
    start(ticket);
  }
  function endTools(){
    const lane=H.mode(active),canRank=rank.enabled("single",lane)&&!active.sent;
    const share=host.canShare()?button('tap-share','邀好友','secondary'):'';
    const submit=canRank?button('publish-score','提交到 TapTap 榜','secondary',!!active.sending):'';
    const offer=tickets.some(t=>t.source===active.id)
      ?button('use-ticket','用券再战本局 · 计入排名','ad-button claimed',false,'data-source="'+active.id+'"')
      :'<span id="ad-slot"></span>';
    const note=canRank?'<small class="board-disclosure">提交后，昵称和单局分'+(rank.enabled('average',lane)&&H.group(history,lane).length>=5?'、五局均分（取整）':'')+'将在 TapTap 榜公开后可见</small>':'';
    return note+'<div class="end-tools">'+share+submit+offer+'</div>';
  }
  function showOffer(){
    const slot=document.getElementById('ad-slot');
    if(!slot||!canOfferVideo()||!active?.recorded)return;
    // Reserve the button before loading so the free game controls never jump under a tap.
    slot.innerHTML=button('tap-ad','<b>广告</b> 看完领 1 张再战券 · 原牌重打','ad-button',true);
    const offer=slot.firstElementChild;
    host.prepareAd().then(ok=>{
      if(!slot.isConnected)return;
      if(ok&&!store.notice())offer.disabled=false;
      else offer.textContent='视频暂不可用 · 可免费开新局';
    });
  }
  async function watchVideo(el){
    const game=active;
    if(!canOfferVideo()||modalKind!=='finish'||game?.phase!=='over'||!game.recorded||tickets.some(t=>t.source===game.id)||busy||!persist())return;
    busy=true;el.disabled=true;ParlorVoice.stop();ParlorSound.stop();
    track('video_request',{});
    try{
      const result=await host.showAd();
      track('video_close',{outcome:result});
      if(result==='complete'&&active===game&&!tickets.some(t=>t.source===game.id)){
        tickets.unshift({source:game.id,seed:game.seed,hero:game.party?.[0],difficulty:sessionDifficulty,score:game.scores[0],time:history[0].time});
        toast(persist()?'再战券已到账 · 也可回小馆使用':'再战券暂存本页，请勿退出，稍后重试保存');
      }else toast(result==='early'?'视频未看完，未获得再战券':'视频暂不可用，可免费开新局');
    }finally{
      busy=false;
      if(modalKind==='finish')finish(true);
    }
  }
  function lockText(){
    if(!supportsAds())return '角色暂未开放，可先预览仙法';
    if(!history.length)return '先免费打完一局，试试三位常驻角色';
    return canOfferVideo()?'完整观看一次视频广告，本机解锁该角色 24 小时':'初入三界，先预览仙法，稍后再来解锁';
  }
  function unlockButton(id,waiting){
    return canOfferVideo()?button('hero-rent',waiting?'正在准备…':'看广告解锁 24 小时','primary',waiting):button('hero-preview','预览仙法','secondary');
  }
  async function lease(id){
    if(!canOfferVideo()||!H.valid(id)||H.unlock(id,prefs,false)||busy||modalKind!=='roster'||!persist())return;
    busy=true;
    try{
      if(!await host.prepareAd()||!canOfferVideo()||modalKind!=='roster'){toast('视频暂不可用，请稍后再试');return;}
      ParlorVoice.stop();ParlorSound.stop();
      const result=await host.showAd();
      if(result!=='complete'){toast(result==='early'?'视频未看完，角色尚未解锁':'视频暂不可用，请稍后再试');return;}
      const n=prefs.journey||(prefs.journey={});
      (n.rent||(n.rent={}))[id]=Date.now()+86400000;
      toast(persist()?H.characters[id].name+' · 已解锁 24 小时':'本页已解锁，保存失败，请暂时不要退出');
    }finally{busy=false;}
  }
  const H=window.ParlorHeroes;
  const roster=window.ParlorRoster.create({prefs,app,button,card,modal,closeModal,toast,persist,sound,haptic,render,afterAction,signed,difficultyNames,get:()=>active,history:()=>history,difficulty:()=>sessionDifficulty,kind:()=>modalKind,social:false,launch:opts=>start(null,opts),lockText,unlockButton,lease});
  function renderLobby(){
    app.innerHTML='<section class="shrine">'+topbar()+
      '<div class="shrine-body"><div class="shrine-copy"><div class="inscription">'+Jade.sigils(crest)+'</div><h1>斗仙牌</h1><p>'+Jade.cloud()+'四人布阵　以牌御法'+Jade.cloud()+'</p>'+
      roster.lobby(active)+
      '</div><div class="mandala">'+Jade.fan(card)+
      people.map((p,i)=>button(i?'hero-pick':'hero-fan','<i></i><span>'+p+'</span>','wuxia wuxia-'+i,false,'data-value="'+(i-1)+'" aria-label="'+(i?'查看'+p:'选择角色')+'"')).join('')+'</div></div>'+
      '<footer>'+button('hero-hall',Jade.icon('star')+'角色','')+button('rules',Jade.icon('book')+'玩法','')+button('records',Jade.icon('scroll')+'战绩','')+rankEntry()+ticketEntry()+'</footer>'+
      '<div class="save-note" role="status">'+esc(store.notice())+'</div></section>';
  }
  function renderRecords(){const entries=history;const win=entries.filter(x=>x.win).length;
    app.innerHTML='<section class="lobby">'+topbar()+'<div class="page"><h1>三界战绩</h1><div class="stats"><div class="stat"><strong>'+entries.length+'</strong><small>最近对局</small></div><div class="stat"><strong>'+(entries.length?Math.round(win/entries.length*100):0)+'<small>%</small></strong><small>胜局占比</small></div><div class="stat"><strong>'+signed(entries.reduce((a,b)=>a+b.score,0))+'</strong><small>累计积分</small></div></div><p>本机保留最近 60 局成绩，含再战。最近 8 局可换牌复盘。</p>'+(!entries.length?'<div class="empty">♧<br>茶已经泡好，<br>来打一局，留下第一笔。</div>':entries.map((x,i)=>'<div class="record"><div>斗仙牌 · '+esc(x.label)+'<p>'+new Date(x.time).toLocaleDateString('zh-CN')+' · '+difficultyNames[x.difficulty]+'牌友</p></div><strong class="'+(x.score>=0?'score-pos':'score-neg')+'">'+signed(x.score)+'</strong>'+(x.rounds?.length?button('study-history','换牌复盘','record-study',false,'data-index="'+i+'"'):'')+'</div>').join(''))+'</div>'+nav()+'</section>';
  }
  function realmRules(){return Jade.guide(crest,button);}
  function rulesHTML(){return realmRules();}
  function renderRules(){app.innerHTML='<section class="lobby">'+topbar()+'<div class="page"><h1>这桌怎么玩</h1><p>点空位看建议，再点一次就能放牌。</p>'+rulesHTML()+'</div>'+nav()+'</section>';}
  function modal(title,body,kind){saveBeat();stopTimers();window.ParlorSound.stop();window.ParlorVoice?.stop();window.ParlorFX?.stop();if(kind==='settings')body=analyticsControl()+'<div class="settings-row"><span>仙法演出<small>牌型专属特效 · 可单独关闭对比</small></span>'+button('spells',prefs.spells?'开':'关','toggle '+(prefs.spells?'on':''))+'</div><div class="settings-row"><span>触感反馈<small>落牌轻振，锁阵和高分加重</small></span>'+button('haptics',prefs.haptics?'开':'关','toggle '+(prefs.haptics?'on':''))+'</div>'+body;app.classList.add('scene-paused');modalKind=kind;overlay.innerHTML='<div class="shade"><section class="modal" data-pane="'+kind+'" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="modal-head"><h2>'+title+'</h2>'+button('close','×','iconbtn',false,'aria-label="关闭弹窗"')+'</div>'+body+'</section></div>';Jade.focus(overlay.querySelector(kind==='intro'?'[data-action=start]':kind==='finish'?'[data-action=again]':'button'));}
  function closeModal(){Jade.restore(app);overlay.innerHTML='';modalKind='';app.classList.remove('scene-paused');window.ParlorFX?.stop();}
  function intro(){modal('斗仙牌',Jade.entry(crest,button,difficultyNames,prefs.difficulty,!!active),'intro');}
  function settings(){modal('小馆设置','<div class="settings-row"><span>牌桌音效<small>洗牌、落牌与胜负提示</small></span>'+button('sound',prefs.sound?'开':'关','toggle '+(prefs.sound?'on':''))+'</div><div class="settings-row"><span>角色语音<small>仙法喊招、报牌与胜局</small></span>'+button('voice',prefs.voice?'开':'关','toggle '+(prefs.voice?'on':''))+'</div><div class="settings-row"><span>牌桌动效<small>关闭后使用轻量提示</small></span>'+button('motion',prefs.motion?'开':'关','toggle '+(prefs.motion?'on':''))+'</div><div class="settings-row"><span>对局节奏<small>调整出牌与仙法演出时长</small></span>'+button('speed',prefs.speed===1?'悠闲':'利落','toggle')+'</div><p class="pause-note">'+esc(store.notice()||'进度和战绩保存在当前设备。')+' 清理缓存可能丢失进度。</p>'+button('close','知道了','primary wide'),'settings');}
  function avatar(p,turn=false,mood=''){if(view==='game'&&active?.party)return roster.avatar(active.party[p]);return '<div class="avatar pixel-avatar a'+p+(turn?' turn':'')+'" data-mood="'+(mood||'neutral')+'" role="img" aria-label="'+people[p]+'的头像'+(turn?'，当前出牌':'')+(mood==='proud'?'，得意':mood==='surprised'?'，惊讶':'')+'"><img src="./portrait-'+['you','alan','laolu','qinghe'][p]+(mood?'-'+mood:'')+'.webp" alt="" width="96" height="96" draggable="false"></div>';}
  function gameHeader(title,subtitle){return '<header class="game-header">'+button('leave','‹','iconbtn',false,'aria-label="暂停或返回小馆"')+'<div class="game-title"><strong>'+(active.rematchOf!=null?'再战 · ':'')+title+'</strong><small>'+subtitle+'</small></div><div class="game-tools">'+button('game-log',Jade.icon('scroll'),'iconbtn',false,'aria-label="对局记录"')+button('game-help','?','iconbtn',false,'aria-label="玩法规则"')+button('settings',Jade.icon('settings'),'iconbtn',false,'aria-label="设置"')+'</div></header>';}
  function render(){
    people.splice(0,4,...(view==='game'&&active?.party?['你',...active.party.slice(1).map(i=>H.characters[i].name)]:['你','阿岚','老陆','青禾']));
    stopTimers();
    app.classList.toggle('scene-paused',!!modalKind||!!(active?.mode==='realm'&&active.phase==='result'&&active.presentationPaused));
    document.getElementById('shell').classList.toggle('no-motion',!prefs.motion);
    if(view==='game'&&active){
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
    const hand=s.hands[0];
    const enabled=['arrange','discard'].includes(s.phase);
    return '<section class="hand-panel"><div class="hand-heading"><strong>你的手牌 · '+hand.length+' 张</strong><span>'+button('clear','清空选择','',!selected.size)+'</span></div><div class="hand" data-enabled="'+enabled+'"><div class="hand-row '+(hand.length<=6?'short':'')+'" style="--count:'+Math.max(2,hand.length)+'">'+hand.map((id,i)=>card(id,{hand:true,selected:selected.has(id),i})).join('')+'</div></div><div class="hand-hint">'+(s.phase==='discard'?'点选要弃掉的牌，也可以一张不弃':'点空位自动选最优牌 · 也可手动选牌')+'</div></section>';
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
    const game = active;
    if (game?.phase!=='over'||game.results.length!==4) return;
    stopTimers();
    if(game.id==null)game.id=game.seed;
    const win = game.scores[0] === Math.max(...game.scores),
      label = "第 " + (1 + game.scores.filter(c => c > game.scores[0]).length) + " 名";
    if(!game.recorded)game.milestone=roster.earn(game,win);
    game.recorded || (history.unshift({
      mode: game.mode,
      lane:H.mode(game),hero:game.party?.[0],day:game.day,
      id: game.id,
      seed: game.seed,
      rematchOf: game.rematchOf,
      time: Date.now(),
      difficulty: sessionDifficulty,
      score: game.scores[0],
      win: win,
      label:(game.party?H.characters[game.party[0]].name+' · ':'')+(game.rematchOf!=null?'再战 · ':'')+label,
      rounds: ParlorStudy.snapshot(game)
    }), history = history.slice(0, 60), history.slice(8).forEach(c => {
      delete c.rounds;
    }), game.recorded = true, persist(), track("match_finish",{difficulty:sessionDifficulty,win:win?1:0}));
    const change=game.scores[0]-game.previousScore;
    const summary=game.rematchOf!=null?'<small class="rematch-delta">上次 '+signed(game.previousScore)+'<br>再战'+
      (change?(change>0?'多 ':'少 ')+Math.abs(change).toLocaleString('zh-CN')+' 分':'持平')+'</small>':'<small>四轮总积分</small>';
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
      controls = '<div class="btnrow">' + button("finish-home", "回小馆", "secondary") + button("again", "免费开新局", "primary") + "</div>",
      total = '<div class="finisher"><i style="--champion:'+standings[0].p+'"></i><div><strong>本局魁首　'+standings[0].name+'</strong><p class="victor-say">四轮比拼，胜负已定</p></div></div><div class="victory"><h2>' + title + '</h2><div class="result-number">' + signed(game.scores[0]) + "</div>" + summary + "</div>";
    modal("本局小记", '<div class="results-grid"><div class="podium">' + details + Jade.review(game.results,button,signed) + '</div><div class="medals">' + total + endTools() + controls + "</div></div>", "finish");
    showOffer();
    if(game.milestone)overlay.querySelector(".modal-head h2").textContent="本局小记　·　"+game.milestone;
    if(game.party)roster.fighter(overlay.querySelector(".finisher i"),game.party[standings[0].p]);
    if (!quiet) {
      sound(win ? "win" : "deal");
      voice(game.scores.indexOf(Math.max(...game.scores)), "win", .08);
    }
  }
  function afterAction() {
    selected.clear();
    realmSuggestedZone = null;
    if (active.phase === "over") {
      render();
      finish();
    } else {
      persist();
      render();
      animateCards();
    }
  }
  function start(ticket = null, opts={}) {
    const previous=active,oldDifficulty=sessionDifficulty;
    const index=ticket?tickets.indexOf(ticket):-1;
    if(ticket&&index<0)return;
    stopTimers();
    const id=Math.max(Date.now(),(history[0]?.id??0)+1,(previous?.id??0)+1);
    active = E.newRealm(ticket?ticket.seed:id>>>0);
    active.id = id;
    H.init(active,ticket?ticket.hero:opts.hero);
    sessionDifficulty=ticket?ticket.difficulty:(opts.level??prefs.difficulty);
    if(ticket){
      active.rematchOf=ticket.source;
      active.previousScore=ticket.score;
      tickets.splice(index,1);
    }
    // Debit and save the new game in a single localStorage write.
    if(!persist()&&ticket){
      tickets.splice(index,0,ticket);
      active=previous;sessionDifficulty=oldDifficulty;
      toast('暂时无法保存进度，再战券已保留');
      return;
    }
    track("match_start",{difficulty:sessionDifficulty});
    realmSuggestedZone = null;
    selected.clear();
    view = "game";
    closeModal();
    render();
    sound("deal");
    if (prefs.motion) {
      const hand=app.querySelector('.hand');
      hand.classList.add('deal-in');
      hand.addEventListener('pointerdown',()=>hand.classList.remove('deal-in'),{once:true,passive:true});
    }
  }
  let background=document.hidden,hostHidden=false;
  function schedule() {
    clearTimeout(timer);
    if (view !== "game" || !active || modalKind || document.hidden || background || busy) return;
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
            sound(l.net > 0 ? "score" + Math.min(3, l.streak) : l.net < 0 ? "setback" : "score");
            if (l.streak >= 2) {
              haptic("medium");
            }
          } else realmDuelCue(r);
        }, s * (1 - a));
      }
      return;
    }
  }
  function updateSelection() {
    document.querySelectorAll(".hand [data-card]").forEach(e => {
      const t = selected.has(Number(e.dataset.card));
      e.classList.toggle("selected", t);
      e.setAttribute("aria-pressed", String(t));
    });
    document.querySelectorAll('[data-action="clear"]').forEach(e => e.disabled = selected.size === 0);
      updatePreview();
      const e = document.querySelector('[data-action="discard"]');
      if (e) {
        e.textContent = selected.size ? "弃 " + selected.size + " 张，补到 8 张" : "保留手牌，补到 8 张";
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
      const e = active.phase === "result" && !revealState().ready ? active.results.slice(0, -1) : active.results;
      modal("修行小记", roster.log(active,e.length)+(e.length ? e.map(t => '<div class="result-detail"><span>第 ' + t.round + " 轮</span><b>" + signed(t.delta[0]) + " 分</b></div>").join("") : "<p>本轮比拼尚未结束。</p>") + '<p class="pause-note">这里只展示已完成比拼的轮次，不提前透露当前结算。</p>', "log");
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
    openStudy(ParlorStudy.snapshot(active), "finish");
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
    if(busy)return;
    try {
      if(command.startsWith("hero-")||command==="close"&&modalKind==="trade")return await roster.action(command,el);
      if(command==='tap-ad')return await watchVideo(el);
      if((command==='tickets'||command==='back-to-tickets')&&view==='lobby'){openTickets();return;}
      if(command==='use-ticket'||command==='confirm-ticket'){
        redeem(Number(el.dataset.source),command==='confirm-ticket');return;
      }
      if(command==='analytics'){
        prefs.analytics=!prefs.analytics;
        persist();settings();return;
      }
      if(command==='ranks'||command==='rank-board'){openRanks(el.dataset.board,el.dataset.lane);return;}
      if(command==='tap-board'||command==='publish-score'||command==='tap-share'){
        el.disabled=true;
        try{
          if(command==='tap-board')await rank.open(el.dataset.board,el.dataset.lane);
          else if(command==='tap-share')await host.share();
          else if(modalKind==='finish'){
            const game=active;
            await rank.submit(game,history);
            if(active===game&&modalKind==='finish'&&game.sent){finish(true);toast('成绩已提交至 TapTap 榜');}
          }
        }catch{toast('TapTap 服务暂不可用，请稍后再试');}
        finally{el.disabled=false;}
        return;
      }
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
      if (command === "intro-realm") {
        ParlorFX.preloadSpells();
        intro();
        return;
      }
      if(command==="rule-page"){Jade.changeGuide(el);return;}
      if(command==="close"&&modalKind==="intro-rules"){intro();return;}
      if (command === "close") {
        if (modalKind === "finish") {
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
        intro();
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
        modal("玩法说明",rulesHTML(),command==="intro-help"&&overlay.querySelector(".gate")?"intro-rules":"rules");
        return;
      }
      if (command === "start" || command === "again") {
        if(command==="again")roster.again(active);else start();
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
      if (!active || view !== "game") return;
      if (command === "clear") {
        selected.clear();
        realmSuggestedZone = null;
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
          track('round_complete',{round:active.round});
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
  function visibility(){
    const hidden=hostHidden||document.hidden;
    if(background===hidden)return;
    background=hidden;
    if (hidden) {
      introMs=foregroundMs();visibleFrom=null;
      gesture=null;
      saveBeat();
      stopTimers();
      window.ParlorSound.stop();
      persist();
      window.ParlorVoice.stop();
      window.ParlorFX.stop();
    } else {
      visibleFrom=performance.now();
      if (view === "game" && (active == null ? void 0 : active.phase) === "result" && !modalKind) {
        render();
      } else {
        schedule();
      }
    }
  }
  document.addEventListener("visibilitychange",visibility);
  document.addEventListener("pointerdown", () => {
    if(document.querySelector('#fx .fx-screen')&&view==='game')window.ParlorFX.stop();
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
  window.ParlorBoot.ready();
  try{
    window.tap?.onHide?.(()=>{hostHidden=true;visibility();});
    window.tap?.onShow?.(()=>{hostHidden=false;visibility();});
  }catch{}
})();
