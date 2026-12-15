/* Shared, presentation-only views for the three realms. */
(function(){
  'use strict';
  const E=window.Parlor;
  const glyphs={
    home:'M2 10 12 2l10 8M5 8v12h5v-6h4v6h5V8M3 21h18',
    settings:'M3 6h5m5 0h8M3 12h11m5 0h2M3 18h2m5 0h11M12 6a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 1 1 4.6 0M19 12a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 1 1 4.6 0M10 18a2.3 2.3 0 1 1-4.6 0 2.3 2.3 0 1 1 4.6 0',
    book:'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1ZM12 6v14M6 9h3m-3 4h3m6-4h3m-3 4h3',
    scroll:'M5 3h14a2 2 0 0 1 2 2v2h-4M5 3a2 2 0 0 0-2 2v12m16-14a2 2 0 0 0-2 2v14a2 2 0 1 1-4 0v-2H2v2a2 2 0 0 0 2 2h11M7 8h6m-6 4h4',
    peak:'M2 20v-8h5v8H2Zm7 0V5h6v15H9Zm8 0V9h5v11h-5Z',
    star:'M12 2l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z M4 3v4M2 5h4m13 12v4m-2-2h4',
    arrow:'M2 12h19m-7-6 7 6-7 6',
    rewind:'M4 12a8 8 0 1 1 2 5M4 5v7h7m1-4v5l3 2'
  };
  function icon(name){
    return '<svg class="jade-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="'+glyphs[name]+'"/></svg>';
  }
  function ring(){
    const turns=Array.from({length:48},(_,i)=>{
      const mark=i%6===0?'M0-157l5-11-5-14-5 14Z':i%3===0?'M0-167v-12':'M0-169v-5';
      return '<path transform="rotate('+(i*7.5)+')" d="'+mark+'"/>';
    }).join('');
    const petals=Array.from({length:8},(_,i)=>'<path transform="rotate('+(i*45)+')" d="M0-40Q-62-87 0-150Q62-87 0-40ZM0-120Q-18-139 0-155Q18-139 0-120Z"/>').join('');
    return '<svg class="celestial-dial" aria-hidden="true" viewBox="-190 -190 380 380"><circle r="185"/><circle r="179"/><circle r="165"/><g class="dial-marks">'+turns+'</g><g class="dial-petals">'+petals+'</g></svg>';
  }
  function cloud(){
    return '<svg viewBox="0 0 108 26" class="jade-cloud" aria-hidden="true"><path d="M0 16h50q-8-10 2-12 8-1 10 5 12-19 24 1 6-4 13 0h9M14 21h64q7 0 7-5 0-6-7-6-7 0-7 5 0 3 6 3M34 12h8m44 4h12m-7 5h15"/></svg>';
  }
  function sigils(crest){
    return E.realmNames.map((name,i)=>'<span>'+crest(i)+name+'</span>').join('<i></i>');
  }
  function sigil(){
    return ring()+'<button class="moon-fan" type="button" data-action="hero-fan" aria-label="选择角色">'+
      '<img class="lotus-gem" src="./icon.svg" alt="" width="90" height="90"><span class="fan-hint">'+icon('star')+'选将</span></button>';
  }
  function promotion(crest){
    const path=E.realmNames.map((realm,z)=>{
      const cards=['10','J','Q','K','A'].slice(0,E.caps[z]).map((face,i)=>
        '<i class="'+(z>0&&i<E.caps[z-1]?'risen':'')+'">'+face+'<b>♥</b></i>').join('');
      return '<div class="step-world w'+z+'"><strong>'+crest(z)+realm+' <em>'+E.caps[z]+' 张</em></strong><div>'+cards+'</div></div>';
    }).join(icon('arrow'));
    return '<div class="promotion">'+path+'</div>';
  }
  function entry(crest,button,names,difficulty,resume){
    const tabs=names.map((n,i)=>button('difficulty',n,difficulty===i?'active':'',false,'data-value="'+i+'" aria-pressed="'+(difficulty===i)+'"')).join('');
    const description=['对手布阵更随性，适合初试三界。','对手会兼顾各界牌力，适合日常切磋。','对手会推演更多组合，只看自己的手牌。'][difficulty];
    return '<div class="gate">'+promotion(crest)+
      '<p class="gate-teach">首轮只摆凡界和灵界。飞升时，金色的牌从左边一界移入，空位由你补齐。</p>'+
      '<div class="gate-select"><b>对手难度</b><div class="difficulty">'+tabs+'</div></div>'+
      '<p class="gate-sub">'+description+' 四人对局，四轮定胜负。</p>'+
      (resume?'<p class="gate-warn">新局会替换上次未完成的对局</p>':'')+
      '<div class="gate-actions">'+button('intro-help',icon('book')+'先看玩法','ghost')+
      button('start',resume?'替换进度并开局':'入座开局','primary')+'</div></div>';
  }
  function guide(crest,button){
    const tabs=['布阵与飞升','各界牌型','灵力与积分','全胜与重布'].map((text,i)=>
      button('rule-page',text,'',false,'data-index="'+i+'" aria-pressed="'+(i===0)+'"')).join('');
    const ranks=E.realmNames.map((name,z)=>'<div class="rank-order veil-'+z+'"><b>'+crest(z)+name+' '+E.caps[z]+' 张</b><span>'+
      E.realmTypes[z].slice().reverse().join(' <i>›</i> ')+'</span></div>').join('');
    const table=E.realmTypes[2].map(label=>'<tr><td>'+label+'</td>'+E.realmTypes.map((row,z)=>
      '<td>'+(row.includes(label)?E.realmBases[z][row.indexOf(label)]:'—')+'</td>').join('')+'</tr>').join('');
    const title=(head,text)=>'<p><b>'+head+'</b>'+text+'</p>';
    const pages=[
      promotion(crest)+title('首轮布阵','你与三名电脑对手各拿 8 张牌。首轮只摆凡界和灵界，第二轮起三界都要摆满。')+
      title('点 ＋ 看推荐','没选牌时点加号，自动选出该界的最强组合。再点该界放入。也可滑选手牌，点未锁定的牌收回。')+
      title('下一轮','凡界升灵界，灵界升仙界，原仙界回到牌池。金色示例牌表示飞升后锁定的牌。剩余手牌可任意弃换，再补足 8 张。'),
      ranks+title('从强到弱','使用去掉大小王的 52 张牌。每一行左侧最强。同牌型先比主体点数，再依次比余牌，花色不分大小。')+
      title('顺子','A 最大，2 最小。A2、A23 和 A2345 可作最小顺子。QKA 能连，KA2 不能连。'),
      '<div class="points-sheet"><table class="rule-table"><thead><tr><th>牌型</th><th>凡界</th><th>灵界</th><th>仙界</th></tr></thead><tbody>'+table+'</tbody></table><div>'+
      title('独立积分表','灵力由牌型基础值加主体点数（2 至 14）得出。顺子和同花顺取最高点，小顺的 A 当 1。')+
      title('两两比拼','每一界都和另外三人比较，按灵力差得失积分。同灵力分出胜负时计 1 分，平局计 0 分。')+
      title('四轮定胜负','每轮基础倍率相同，四轮总分最高者获胜。四人的积分之和为零，积分不能充值或兑换。')+'</div></div>',
      title('全胜加分','从第二轮开始，对同一位对手三界都不输，且至少赢一界，就再赢一次双方的净分。每位对手分开计算。')+
      '<div class="rule-reset"><span>得证大道<small>全胜至少两家</small></span><span>隐忍渡劫<small>被至少两家全胜</small></span></div>'+
      title('十三张重布','触发任一结果，下轮收回场上全部 10 张牌，与剩下的 3 张手牌合并，跳过弃牌和补牌，直接重布三界。')+
      title('本界三胜','同一界赢了三位对手，画面会亮起三胜标记。只有上面的跨界全胜才有额外加分。')
    ];
    return '<section class="jade-guide"><div class="guide-tabs">'+tabs+'</div>'+pages.map((html,i)=>
      '<div class="guide-sheet"'+(i?' hidden':'')+'>'+html+'</div>').join('')+'</section>';
  }
  function changeGuide(el){
    const guide=el.closest('.jade-guide'),index=Number(el.dataset.index);
    if(!guide)return;
    guide.querySelectorAll('.guide-tabs button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));
    guide.querySelectorAll('.guide-sheet').forEach((page,i)=>{page.hidden=i!==index;});
  }
  function review(results,button,signed){
    const labels=['一','二','三','四'];
    const scores=results.map(r=>r.delta[0]);
    const tiles=scores.map((n,i)=>button('study-round-end',
      '<span>第'+labels[i]+'轮</span><b>'+signed(n)+'</b>',n>0?'gain':n<0?'loss':'even',false,
      'data-index="'+i+'" aria-label="复盘第'+labels[i]+'轮，净积分 '+signed(n)+'"')).join('');
    return '<div class="rounds-link"><div class="rounds-title">'+button('final-review',icon('rewind')+'换牌复盘','')+
      '<small>点选任意一轮</small></div><div class="rounds-tiles">'+tiles+'</div></div>';
  }
  function handStatus(panel,count,selected){
    const text=panel?.querySelector('.hand-heading strong');
    if(!text)return;
    text.innerHTML='<span>手牌 <b>'+count+'</b></span>'+(selected?'<em>已选 '+selected+' 张</em>':'');
  }
  function preview(slot,id){
    const present=id!==undefined;
    const sign=present?E.suits[id%4]:'';
    const key=present?String(id):'';
    if(slot.dataset.preview===key)return;
    slot.dataset.preview=key;
    slot.classList.toggle('preview-card',present);
    slot.classList.toggle('red-preview',present&&id%2===1);
    slot.innerHTML=present?'<b>'+E.face(id)+'</b><i>'+sign+'</i>':'+';
  }
  // Every modal consumes its own tab cycle. Remember the invoking control
  // by action because the board underneath may be redrawn before returning.
  let previous=null;
  function restore(root){
    const key=previous;
    previous=null;
    if(key)requestAnimationFrame(()=>{
      if(!document.querySelector('#overlay .modal'))focus(root.querySelector('[data-action="'+key+'"]'));
    });
  }
  function focus(el){
    if(el&&!el.disabled){
      try{el.focus({preventScroll:true});}catch{el.focus();}
    }
  }
  function watch(parent,layer){
    layer.addEventListener('keydown',e=>{
      if(e.key!=='Tab')return;
      const buttons=[...layer.querySelectorAll('button:not([disabled]),[tabindex="0"]')].filter(b=>b.getClientRects().length);
      if(!buttons.length)return;
      const i=buttons.indexOf(document.activeElement);
      if(i===-1||(i===buttons.length-1&&!e.shiftKey)||(i===0&&e.shiftKey)){
        e.preventDefault();(e.shiftKey?buttons[buttons.length-1]:buttons[0]).focus();
      }
    });
    parent.addEventListener('click',e=>{
      const key=e.target.closest('[data-action]')?.dataset.action;
      previous=key&&/^[a-z-]+$/.test(key)?key:null;
    },true);
  }
  window.ParlorJade={icon,sigil,cloud,entry,review,sigils,preview,handStatus,focus,restore,watch,guide,changeGuide};
})();
