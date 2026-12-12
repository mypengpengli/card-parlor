/* Offline voice playback for original VoxCPM2 performances. */
(function(){
  'use strict';
  const bank=window.ParlorVoiceData,caption=document.getElementById('voice-caption'),cache=new Map();
  let enabled=true,captionTimer=null,token=0,current=null,pending=null,lastCallout=0;const nodes=new Set(),timers=new Set();
  const priorities={ambient:0,callout:1,card:2,result:3,preview:4};
  const mu=Float32Array.from({length:256},(_,i)=>(i&128?-1:1)*(256**((i&127)/127)-1)/255);
  function decode(id,ctx){
    if(cache.has(id))return cache.get(id);
    const item=bank?.lines?.[id];if(!item)return null;
    const bytes=atob(item.mu||item.pcm),buffer=ctx.createBuffer(1,item.mu?bytes.length:bytes.length/2,bank.sampleRate),data=buffer.getChannelData(0);
    if(item.mu){for(let i=0;i<bytes.length;i++)data[i]=mu[bytes.charCodeAt(i)];}
    else for(let i=0,j=0;i<bytes.length;i+=2,j++){let value=bytes.charCodeAt(i)|(bytes.charCodeAt(i+1)<<8);if(value&32768)value-=65536;data[j]=value/32768;}
    cache.set(id,buffer);return buffer;
  }
  function clearTimer(timer){if(timer!==null){clearTimeout(timer);timers.delete(timer);}}
  function later(fn,ms){const timer=setTimeout(()=>{timers.delete(timer);fn();},ms);timers.add(timer);return timer;}
  function hideCaption(){clearTimer(captionTimer);captionTimer=null;caption.className='';caption.replaceChildren();}
  function stop(){token++;pending=null;current=null;for(const timer of timers)clearTimeout(timer);timers.clear();captionTimer=null;caption.className='';caption.replaceChildren();for(const node of nodes){try{node.stop();}catch{}try{node.disconnect();}catch{}}nodes.clear();window.ParlorSound?.duck(false);}
  function show(item,seat,name,duration){
    const layout=document.querySelector('.dd-game')?'layout-dd':document.querySelector('.realm-game')?'layout-realm':'layout-lobby';
    caption.className='seat-'+seat+' '+layout+(document.querySelector('.duel-game')?' layout-reveal':'')+(document.querySelector('.finisher')?' layout-podium':'');
    const victory=document.querySelector('.victor-say');if(victory)victory.textContent=item.text;
    const who=document.createElement('strong'),text=document.createElement('span');who.textContent=name||'';text.textContent=item.text;caption.replaceChildren(who,text);const mine=token;requestAnimationFrame(()=>{if(mine===token&&enabled&&!document.hidden)caption.classList.add('show');});
    clearTimer(captionTimer);captionTimer=later(hideCaption,Math.max(900,duration*1000+180));
  }
  function sequence(ids,seat=0,name='',delay=0,options={}){
    const entries=ids.map(id=>({id,item:bank?.lines?.[id]})).filter(entry=>entry.item);if(!enabled||document.hidden||!entries.length)return false;
    const ctx=window.ParlorSound?.context(),output=window.ParlorSound?.output();if(!ctx||!output)return false;
    const kind=options.kind||(ids.some(id=>/_(win|sweep)$/.test(id))?'result':'card'),priority=priorities[kind]??2,now=Date.now();
    if(kind==='callout'&&now-lastCallout<(options.cooldown??2200))return false;
    if(current){const remaining=current.until-now;if(priority<current.priority)return false;
      if(priority===current.priority&&remaining>0&&remaining<=420){pending={ids:ids.slice(),seat,name,options,expires:now+500};return true;}
      // Timely new card information replaces stale card information in fast play.
      // Ambient/callout speech never interrupts another line of the same class.
      if(priority===current.priority&&priority<2)return false;
    }
    stop();if(kind==='callout')lastCallout=now;const mine=token;let audioOffset=Math.max(0,delay),wallOffset=audioOffset*1000;
    current={kind,priority,seat,ids:ids.slice(),until:now+Math.round((audioOffset+entries.reduce((n,e)=>n+e.item.duration+.045,0))*1000)};window.ParlorSound?.duck(true);
    entries.forEach(({id,item},index)=>{const buffer=decode(id,ctx);if(!buffer)return;const source=ctx.createBufferSource(),gain=ctx.createGain(),start=ctx.currentTime+audioOffset,end=start+buffer.duration,level=item.speaker==='female'?.62:.66;source.buffer=buffer;gain.gain.setValueAtTime(.0001,start);gain.gain.exponentialRampToValueAtTime(level,start+.018);gain.gain.setValueAtTime(level,Math.max(start+.02,end-.08));gain.gain.exponentialRampToValueAtTime(.0001,end);source.connect(gain);gain.connect(output);source.onended=()=>{nodes.delete(source);try{source.disconnect();gain.disconnect();}catch{}};nodes.add(source);source.start(start);const reveal=()=>{if(mine===token&&enabled&&!document.hidden)show(item,seat,name,buffer.duration);};if(index===0&&wallOffset===0)reveal();else later(reveal,wallOffset);audioOffset+=buffer.duration+.045;wallOffset=audioOffset*1000;});
    current.until=now+wallOffset;later(()=>{if(mine!==token)return;const next=pending;pending=null;current=null;window.ParlorSound?.duck(false);if(next&&next.expires>=Date.now())sequence(next.ids,next.seat,next.name,0,next.options);},wallOffset);return true;
  }
  function say(id,seat=0,name='',delay=0,options={}){return sequence([id],seat,name,delay,options);}
  window.ParlorVoice={say,sequence,stop,set(on){enabled=!!on;if(!enabled)stop();},has(id){return !!bank?.lines?.[id];},status(){return {current:current?{kind:current.kind,seat:current.seat,ids:current.ids.slice()}:null,pending:pending?pending.ids.slice():null,nodes:nodes.size};}};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
})();
