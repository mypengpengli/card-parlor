/* Frames authored in the HyperFrames project videos/card-parlor-fx. */
(function(){
  'use strict';
  const layer=document.getElementById('fx'),images={},jobs=new Set();let expiry,lastSpellEvent='';
  const clips={collision:{file:'./fx-collision.webp',frames:36},ascension:{file:'./fx-ascent-small.webp',frames:72,width:384,height:216,columns:8}};
  const spells={'对子':{key:'pair',name:'两仪印',level:1},'两对':{key:'two-pairs',name:'双星照',level:1},'三条':{key:'triple',name:'三印归一',level:2},'顺子':{key:'straight',name:'御剑连锋',level:2},'同花':{key:'flush',name:'花雨成阵',level:2},'葫芦':{key:'fullhouse',name:'仙阙合璧',level:3},'四条':{key:'four',name:'四象镇印',level:3},'同花顺':{key:'straight-flush',name:'龙吟剑阵',level:4}};
  Object.keys(spells).forEach(label=>{const key=spells[label].key;clips[key]={file:'./spell-'+key+'.webp',frames:18,width:320,height:180,columns:6};});
  function imageFor(key){if(!images[key]){const img=new Image();img.src=clips[key].file;images[key]=img;}return images[key];}
  function sprite(host,key,rate=1,frozen=false,offset){
    if(jobs.size>=3){const oldest=jobs.values().next().value;cancelAnimationFrame(oldest.id);oldest.canvas.remove();jobs.delete(oldest);}
    const img=imageFor(key),spec=clips[key],w=spec.width||480,h=spec.height||270,cols=spec.columns||8,canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;canvas.className='fx-atlas';canvas.dataset.clip=key;host.appendChild(canvas);const ctx=canvas.getContext('2d');let start=null,frame=-1;
    const job={id:0,canvas};jobs.add(job);
    function draw(t){if(!canvas.isConnected||document.hidden){jobs.delete(job);canvas.remove();return;}if(start===null)start=t-(offset||0)*spec.frames*1000/(24*rate);const n=frozen?(offset==null?8:Math.floor(offset*spec.frames)):Math.floor((t-start)/1000*24*rate);if(n>=spec.frames||t-start>1500&&!img.naturalWidth){jobs.delete(job);canvas.remove();return;}
      if(n!==frame&&img.complete&&img.naturalWidth){ctx.clearRect(0,0,w,h);ctx.drawImage(img,(n%cols)*w,Math.floor(n/cols)*h,w,h,0,0,w,h);frame=n;if(frozen){jobs.delete(job);return;}}job.id=requestAnimationFrame(draw);
    }job.id=requestAnimationFrame(draw);
  }
  function stop(){clearTimeout(expiry);for(const j of jobs){cancelAnimationFrame(j.id);j.canvas.remove();}jobs.clear();layer.replaceChildren();}
  function play(title,sub,kind){
    stop();const screen=document.createElement('div');screen.className='fx-screen fx-'+kind;
    const baked=title==='得证大道';
    if(!baked){const heading=document.createElement('div');heading.className='fx-title';heading.textContent=title;screen.appendChild(heading);}
    const caption=document.createElement('small');caption.textContent=sub;if(baked)caption.className='baked-caption';screen.appendChild(caption);
    layer.appendChild(screen);sprite(screen,baked?'ascension':'collision',baked?1:.8);expiry=setTimeout(stop,baked?3000:2700);
  }
  const realmNames=[{'对子':'两仪初印','顺子':'飞剑破风','同花':'落花轻阵','同花顺':'清龙出岫'},{'对子':'双印环灵','三条':'三印归元','顺子':'灵剑回旋','同花':'花雨灵阵','同花顺':'灵龙回锋'},{'对子':'双印镇天','两对':'双星照天','三条':'三印封天','顺子':'万剑归阵','同花':'天花法域','葫芦':'仙阙合璧','四条':'四象镇印','同花顺':'金龙剑域'}];
  window.ParlorFX={play,stop,spellInfo(label,z=0){const base=spells[label];return base?Object.assign({},base,{name:realmNames[z]?.[label]||base.name,realm:z}):null;},preloadSpells(){Object.keys(spells).forEach(label=>imageFor(spells[label].key));},spell(host,label,eventKey,paused=false,rate=1,z=0,offset){const info=spells[label];if(!host||!info)return false;host.dataset.spell=info.key;host.dataset.realm=String(z);const frozen=paused||eventKey===lastSpellEvent&&offset==null;host.dataset.fresh=String(!frozen);if(!paused)lastSpellEvent=eventKey;
    const ornament=document.createElement('div');ornament.className='spell-chrome realm-'+z+(frozen?'':' live');ornament.setAttribute('aria-hidden','true');ornament.innerHTML=z===0?'<i class="earth-line"></i>':z===1?'<i class="spirit-ring"></i><i class="spirit-ring inner"></i>':'<i class="heaven-ring"></i><i class="heaven-ring inner"></i>'+Array.from({length:6},(_,i)=>'<i class="rune" style="--rune-angle:'+(i*60)+'deg"></i>').join('');ornament.style.animationDuration=(750/rate)+'ms';ornament.style.animationDelay=-(offset||0)*750/rate+"ms";host.appendChild(ornament);sprite(host,info.key,rate,frozen,offset);return true;},impact(host){if(host)sprite(host,'collision',1.3);}};
  imageFor('collision');imageFor('ascension');
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
})();
