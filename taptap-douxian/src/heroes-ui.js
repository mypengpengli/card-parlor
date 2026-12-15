(function(root){
  'use strict';
  const H=root.ParlorHeroes,heroes=H.characters;
  const hues=['#81e4cb','#ffce76','#d5a6ff','#9bd9ff','#ff9367','#a6acff'];
  const style=i=>'--hx:'+i%3*50+'%;--hy:'+Math.floor(i/3)*100+'%;--tint:'+hues[i];
  const face=(i,cls='')=>'<i class="immortal '+cls+'" style="'+style(i)+'" aria-hidden="true"></i>';
  const when=i=>i===1?'自动触发':i===3?'本轮结算时使用':'首轮布阵或弃牌前';
  // The fingertip points at the button. It never receives a tap of its own.
  const finger='<svg class="cast-finger" aria-hidden="true" viewBox="0 0 42 38"><path d="M38 14L27 6Q25 4 22 4H16C12 4 13 9 16 10L21 11H5C1 11 1 17 5 17H15C11 17 11 23 15 23H17C13 23 14 28 17 28H20C17 29 18 33 21 33H29Q33 33 38 29Z"/><path d="M21 11h4M15 17h5M17 23h4M20 28h3"/></svg>';
  function fighter(el,i){
    if(!el)return;
    if(i>=3){el.style.backgroundImage='url("./adepts.webp")';el.style.backgroundSize='400% 300%';}
    el.style.backgroundPositionY=(i>=3?(i-3)*50:(i+1)*100/3)+'%';
  }
  function create(ctx){
    const {prefs,button,card,modal,toast,closeModal,persist,sound,haptic,social}=ctx;
    let pick=0,level=1,give=[],take=[],waiting=false;
    const available=id=>H.unlock(id,prefs,social);
    const badge=id=>available(id)||(ctx.videoWait()===0?'广告解锁':'高级角色');
    const count=id=>prefs.journey?.mastery?.[id]||0;
    function earn(g,win){
      const advanced=[3,4,5],owned=advanced.map(i=>available(i)==='已修成');
      H.earn(g,prefs,win);
      const newNames=advanced.filter((id,index)=>!owned[index]&&available(id)==='已修成').map(i=>heroes[i].name);
      if(newNames.length)return '永久解锁 '+newNames.join('、');
      if(g.party&&count(g.party[0])===3)return heroes[g.party[0]].name+' 金框已点亮';
      return '';
    }
    function lobby(g){
      const i=social?3+H.today()%3:H.valid(prefs.favorite)&&available(prefs.favorite)?prefs.favorite:0;
      const main=button('hero-pick',face(i)+'<b>仙法斗仙</b><small>'+(social?heroes[i].name+(available(i)==='已修成'?' · 已得':' · 限免'):'六仙选将')+'</small><em>›</em>','enter hero-portal',false,attr(i));
      const other=button('intro-realm','经典斗仙','path-btn')+(social?button('hero-day','今日同局','path-btn today-path'):'');
      const resume=g?button('resume','继续'+(g.party?heroes[g.party[0]].name:g.day?'同局':'经典')+' · 第 '+g.round+' 轮　›','resume-path'):'';
      return '<div class="paths">'+resume+main+'<div>'+other+'</div></div>';
    }
    function quest(id){
      const n=prefs.journey||{},v=[n.wins||0,n.games||0,n.runs||0][id-3],t=[3,10,5][id-3];
      if(social&&t&&v<t)return ['累计夺魁 3 次','打完 10 局斗仙','打出 5 次同花顺'][id-3]+' 永久解锁　'+v+' / '+t;
      if(!available(id)){
        if(!ctx.supportsAds())return '在 TapTap 客户端可看广告解锁 24 小时';
        if(ctx.videoWait()>0)return '打完一局且前台满 1 分钟后，可看广告解锁 24 小时';
        return '完整看完 1 条广告，仅解锁'+heroes[id].name+'，本机可用 24 小时';
      }
      if(id>=3&&!social){
        const end=new Date(prefs.journey.rent[id]);
        return '已解锁至 '+(end.getMonth()+1)+' 月 '+end.getDate()+' 日 '+end.toTimeString().slice(0,5)+'　·　期间可多次出战';
      }
      return count(id)>=3?'已修得金框　·　出战 '+count(id)+' 局':'再打 '+(3-count(id))+' 局点亮专属金框';
    }
    const attr=i=>'data-value="'+i+'"';
    let refreshTimer;
    function stopRefresh(){clearTimeout(refreshTimer);}
    // Update labels in place. Never replace the preview button with a video action.
    function refresh(){
      stopRefresh();
      if(ctx.kind()!=='roster'||waiting||document.hidden)return;
      const pane=document.querySelector('[data-pane=roster]');
      if(!pane)return;
      const wait=ctx.videoWait(),ok=available(pick);
      if(!!ok!==!!pane.querySelector('[data-action=hero-play]')||
         (!ok&&wait===0)!==!!pane.querySelector('[data-action=hero-rent]')){
        hall();return;
      }
      let next=wait>0?wait:Infinity;
      pane.querySelectorAll('.hero-tile').forEach((tile,i)=>{
        if(i<3)return;
        const unlocked=available(i);
        tile.classList.toggle('dimmed',!unlocked);
        tile.classList.toggle('rentable',!unlocked&&wait===0);
        tile.querySelector('small').textContent=badge(i);
        const left=prefs.journey?.rent?.[i]-Date.now();
        if(left>0)next=Math.min(next,(left-1)%60000+1);
      });
      pane.querySelector('.hero-paint>b').textContent=badge(pick);
      if(Number.isFinite(next))refreshTimer=setTimeout(refresh,Math.ceil(next)+5);
    }
    function lockedActions(){
      const preview=button('hero-preview','预览仙法','secondary',waiting);
      if(!ctx.supportsAds())return preview;
      const video=ctx.videoWait()===0
        ?button('hero-rent',waiting?'正在准备…':'看广告解锁 24 小时','primary rent-video',waiting)
        :'<span class="rent-hint">'+(ctx.history().length?'前台满 1 分钟开放':'完成首局后开放')+'</span>';
      return preview+video;
    }
    function hall(){
      stopRefresh();
      const h=heroes[pick],ok=available(pick),g=ctx.get();
      const tiles=heroes.map((v,i)=>button('hero-select',face(i)+'<span>'+v.name+'</span><small>'+badge(i)+'</small>',
        'hero-tile'+(i===pick?' chosen':'')+(count(i)>=3?' gilded':'')+(available(i)?'':' dimmed'),waiting,
        attr(i)+' style="'+style(i)+'" aria-pressed="'+(pick===i)+'"')).join('');
      const levels=ctx.difficultyNames.map((n,i)=>button('hero-level',n,i===level?'chosen':'',waiting,attr(i)+' aria-pressed="'+(i===level)+'"')).join('');
      const fight=ok?'<div>'+levels+'</div>'+button('hero-play',g&&g.phase!=='over'?'替换旧局出战':'选定出战　›','primary',waiting):lockedActions();
      modal('仙法斗仙　·　择仙出战','<div class="hero-gallery" style="'+style(pick)+'"><div class="hero-paint">'+face(pick)+
        '<div><small>'+h.title+'</small><strong>'+h.name+'</strong></div><b>'+badge(pick)+'</b></div><div class="hero-info"><div class="hero-tiles">'+tiles+
        '</div><div class="hero-lore"><h3><i>'+h.sign+'</i>'+h.skill+'<small>'+when(pick)+' · 每局一次</small></h3><p>'+h.desc+'</p><div>'+quest(pick)+'</div></div>'+
        '<div class="hero-launch">'+fight+'</div></div></div>','roster');
      if(waiting)document.querySelector('[data-pane=roster] [data-action=close]').disabled=true;
      refresh();
    }
    function open(id){
      pick=H.valid(id)?id:social?3+H.today()%3:0;
      level=prefs.difficulty;hall();
    }
    function day(){
      const d=H.today(),items=H.group(ctx.history(),'daily');
      const text=items.length?'今日最佳 '+ctx.signed(Math.max(...items.map(r=>r.score)))+' 分　·　已挑战 '+items.length+' 次':'今日还未挑战';
      modal('今日同局','<div class="day-offer"><strong>'+new Date(d*86400000).toISOString().slice(5,10).replace('-',' 月 ')+' 日</strong><h3>同一手牌，谁能夺魁？</h3><p>所有人使用相同的发牌顺序和标准难度。<br>不带角色技能，可反复挑战。北京时间零点换牌。</p><b>'+text+'</b>'+
        button('hero-daily',ctx.get()?'替换旧局，开始挑战':'开始挑战　›','primary',false,attr(d))+'</div>','day');
    }
    function flash(i,where,text){
      const el=document.createElement('div');
      el.className='hero-burst';el.style.cssText=style(i);
      el.innerHTML='<i>'+heroes[i].sign+'</i><span>'+text+'</span>';
      where.querySelector('.hero-burst')?.remove();where.appendChild(el);
      if(!prefs.motion||!prefs.spells)el.classList.add('still');
      setTimeout(()=>el.remove(),1100);
      sound(['place','seal','ascend','ascend','deal','seal'][i]);haptic(i===3?'medium':'light');
    }
    function trade(g){
      const id=g.party[0],h=heroes[id],top=H.choices(g),blind=id===0;
      const tiles=(ids,cmd,sel)=>ids.map(c=>button(cmd,card(c,{}),sel.includes(c)?'picked':'',false,attr(c)+' aria-pressed="'+sel.includes(c)+'"')).join('');
      const valid=give.length&&(blind||give.length===take.length);
      const hint=blind?'指定一张手牌，盲换牌堆顶一张。可取消。':(id===4?'可换一至两张':'可换一张')+'，上下选择等量牌。看牌后即消耗本局机会。';
      modal(h.name+'　·　'+h.skill,'<div class="hero-trade" style="'+style(id)+'"><p>'+hint+'</p><div><b>牌堆顶</b>'+(blind?card(null):tiles(top,'hero-take',take))+'</div><div><b>手牌</b>'+tiles(g.hands[0],'hero-give',give)+'</div><footer>'+
        button('hero-pass',blind?'取消':'保留原牌','secondary')+button('hero-exchange','换入 '+give.length+' 张','primary',!valid)+'</footer></div>','trade');
    }
    function finishTrade(g,pass){
      const id=g.party[0];
      if(pass&&id===0){closeModal();ctx.render();return;}
      H.swap(g,0,pass?[]:give,pass?[]:id===0?H.choices(g):take);
      closeModal();ctx.afterAction();flash(id,ctx.app,pass?'保留原牌':heroes[id].skill+' · 换入 '+give.length+' 张');
    }
    function decorate(g){
      if(!g.party&&!g.day)return;
      const app=ctx.app,head=app.querySelector('.game-header'),title=head.querySelector('.game-title strong');
      if(g.day){title.textContent='今日同局';return;}
      title.textContent='仙法斗仙';
      const i=g.party[0],h=heroes[i],ready=app.querySelector('.result-ready'),rewind=ready&&H.canRewind(g);
      const enabled=rewind||H.choices(g).length>0;
      const label=g.spent[0]?'本局已用':i===1?'自动护体':i===3?rewind?'回溯本轮':'结算时可用':enabled?'点此施法':g.round===4?'已过时机':'下轮弃牌前';
      const cmd=enabled?(rewind?'hero-rewind':'hero-skill'):'game-log';
      if(g.phase==='result'&&!rewind){
        const blocked=g.results[g.round-1]?.block;
        if(ready&&blocked)app.querySelector('.realm-stake').textContent=(blocked.seat?'老陆':'你')+' · 护体挡下 '+blocked.amount+' 分';
        return;
      }
      if(rewind)app.querySelector('.realm-progress').hidden=true;
      const guide=enabled&&!g.looking&&!prefs.castGuideSeen?.[i]&&!ctx.kind()&&!document.hidden;
      const cue=guide&&prefs.motion&&prefs.spells;
      const cost=i===0?'每局一次，可取消':rewind?'每局一次，重新布阵':'看牌即用，每局一次';
      const attrs='style="'+style(i)+'" aria-label="'+h.name+' · '+h.skill+'，'+label+(enabled?'，'+cost:'，查看技能说明')+'"';
      head.insertAdjacentHTML('beforeend',button(cmd,face(i)+'<b>'+h.name+' · '+h.skill+'</b><span>'+label+'</span>'+(cue?finger:''),
        'hero-trigger'+(enabled?' lit':'')+(cue?' cast-guide':''),false,attrs));
      if(enabled&&!rewind){
        const effect=i===0?'盲换 1 张':'看 '+h.n+' 张';
        const text='<span><b>施法 · '+effect+'</b><small>'+cost+'</small></span>';
        app.querySelector('.actionbar').insertAdjacentHTML('afterend',button('hero-quick',face(i)+text,'hero-quick',false,
          'aria-label="'+h.skill+'，'+effect+'，'+cost+'" aria-haspopup="dialog"'));
      }
      // One cue per role, including across reloads on clients with storage.
      if(guide){
        (prefs.castGuideSeen||(prefs.castGuideSeen={}))[i]=true;
        persist();
      }
      fighter(app.querySelector('.player-stance'),i);
      if(g.replayRound===g.round&&g.phase==='arrange'){
        app.querySelector('.realm-instruction h2').textContent='时光回溯';
        app.querySelector('.realm-instruction p').textContent='对手原阵不变，重排本轮手牌';
      }
      if(g.looking&&!ctx.kind())trade(g);
    }
    function log(g,rounds){
      if(!g.party)return '';
      return '<div class="hero-log">'+g.party.map((id,p)=>{
        const h=heroes[id],r=g.spent[p],used=r&&(p===0&&id!==1||r<=rounds);
        return '<div>'+face(id)+'<span><strong>'+(p?'':'你 · ')+h.name+'　'+h.skill+'</strong><small>'+h.desc+'</small></span><b>'+(used?'第 '+r+' 轮已用':when(id))+'</b></div>';
      }).join('')+'</div>';
    }
    function again(g){
      if(g.day)return day();
      if(g.party&&!available(g.party[0]))return open(g.party[0]);
      ctx.launch({hero:g.party?.[0],level:ctx.difficulty()});
    }
    function action(cmd,el){
      const g=ctx.get(),id=Number(el?.dataset.value);
      if(waiting)return;
      switch(cmd){
        case 'hero-pick':open(id);break;
        case 'hero-fan':case 'hero-hall':open(prefs.favorite);break;
        case 'hero-select':if(H.valid(id)){pick=id;hall();sound('place');}break;
        case 'hero-level':level=id;hall();break;
        case 'hero-preview':flash(pick,document.querySelector('.hero-paint'),heroes[pick].skill);break;
        case 'hero-rent':
          waiting=true;hall();
          return ctx.lease(pick).finally(()=>{waiting=false;if(ctx.kind()==='roster')hall();});
        case 'hero-play':
          if(!available(pick)){hall();return;}
          prefs.favorite=pick;ctx.launch({hero:pick,level});break;
        case 'hero-day':day();break;
        case 'hero-daily':if(H.today()!==id)return day();ctx.launch({day:id,level:1});break;
        case 'hero-retry':
          if(!social||!g||g.phase!=='over'||g.day||prefs.journey.lastRetry===H.today())return;
          prefs.journey.lastRetry=H.today();ctx.launch({seed:g.seed,hero:g.party?.[0],level:ctx.difficulty()});break;
        case 'hero-quick':case 'hero-skill':
          if(!H.choices(g).length)return;
          ctx.app.querySelector('.cast-guide')?.classList.remove('cast-guide');
          give=[];take=[];if(g.party[0]!==0){g.looking=true;persist();}trade(g);break;
        case 'hero-take':case 'hero-give':{
          const a=cmd==='hero-take'?take:give;
          if(a.includes(id))a.splice(a.indexOf(id),1);
          else{if(a.length===(g.party[0]===4?2:1))a.shift();a.push(id);}
          trade(g);break;
        }
        case 'hero-exchange':finishTrade(g,false);break;
        case 'hero-pass':case 'close':finishTrade(g,true);break;
        case 'hero-rewind':H.rewind(g);ctx.afterAction();flash(3,ctx.app,'时光回溯 · 重新布阵');break;
      }
    }
    const avatar=id=>'<div class="avatar hero-avatar" role="img" aria-label="'+heroes[id].name+'">'+face(id)+'</div>';
    return {earn,lobby,decorate,action,again,log,avatar,open,fighter,refresh,stopRefresh};
  }
  root.ParlorRoster={create};
})(window);
