/* Original procedural sound design. No samples, recordings or network resources. */
(function(){
  'use strict';
  let ctx,master,limiter,enabled=true,offset=0;const nodes=new Set();
  function ready(){try{if(!ctx){const C=window.AudioContext||window.webkitAudioContext;if(!C)return false;ctx=new C();master=ctx.createGain();master.gain.value=.55;limiter=ctx.createDynamicsCompressor();limiter.threshold.value=-15;limiter.ratio.value=8;master.connect(limiter);limiter.connect(ctx.destination);}if(ctx.state==='suspended')ctx.resume().catch(()=>{});return true;}catch{return false;}}
  function track(n){nodes.add(n);n.onended=()=>{nodes.delete(n);try{n.disconnect();}catch{}};return n;}
  function tone(hz,at,duration,volume=.1,type='sine',end=hz){
    const t=ctx.currentTime+at+offset,o=track(ctx.createOscillator()),g=ctx.createGain();o.type=type;o.frequency.setValueAtTime(hz,t);o.frequency.exponentialRampToValueAtTime(Math.max(15,end),t+duration);g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(volume,t+.008);g.gain.exponentialRampToValueAtTime(.0001,t+duration);o.connect(g);g.connect(master);o.start(t);o.stop(t+duration+.03);
  }
  function noise(at,duration,volume,freq,end){
    const n=Math.ceil(ctx.sampleRate*duration),b=ctx.createBuffer(1,n,ctx.sampleRate),d=b.getChannelData(0);let seed=1927;
    for(let i=0;i<n;i++){seed=(seed*1664525+1013904223)>>>0;d[i]=(seed/4294967296*2-1)*(1-i/n);}
    const t=ctx.currentTime+at+offset,s=track(ctx.createBufferSource()),filter=ctx.createBiquadFilter(),g=ctx.createGain();s.buffer=b;filter.type='bandpass';filter.Q.value=.8;filter.frequency.setValueAtTime(freq,t);filter.frequency.exponentialRampToValueAtTime(end||freq,t+duration);g.gain.setValueAtTime(volume,t);g.gain.exponentialRampToValueAtTime(.0001,t+duration);s.connect(filter);filter.connect(g);g.connect(master);s.start(t);
  }
  function play(kind='tap',delay=0,realm=0){
    if(!enabled||document.hidden||!ready())return;
    offset=Math.max(0,delay);
    if(kind==='tap'){tone(760,0,.055,.045,'triangle',620);return;}
    if(kind==='pulse'){
      noise(0,.085,.12,2700,820);tone(265,0,.095,.065,'triangle',110);
      tone([660,784,988][realm]||660,.014,.11,.024,'sine');return;
    }
    if(kind==='invoke'){noise(0,.2,.07,420,2450);tone(185,0,.21,.038,'triangle',540);return;}
    if(kind.startsWith('spell-')){const key=kind.slice(6),level=key==='straight-flush'?4:key==='four'||key==='fullhouse'?3:key==='pair'||key==='two-pairs'?1:2,z=Math.max(0,Math.min(2,Number(realm)||0));noise(0,.13,.1+level*.035+z*.015,2200,level>=3?180:800);tone(level>=3?90:280,0,.22,.045+level*.02+z*.01,'triangle',level>=3?35:150);const base=({pair:523,'two-pairs':698,triple:659,straight:880,flush:1046,fullhouse:392,four:261,'straight-flush':784}[key]||523)*(1+z*.06);for(let i=0;i<level+1;i++)tone(base*Math.pow(1.25,i),i*.035,.19,.035,'sine');if(key==='straight')noise(.05,.17,.085,4800,720);
    if(key==='flush')for(let i=1;i<5;i++)tone(1100+i*160,i*.052,.16,.022);
    if(key==='four'||key==='fullhouse')tone(130,.105,.29,.085,'triangle',40);
    if(key==='straight-flush')noise(.055,.38,.13,210,3250);
    if(z===2)tone(110,0,.28,.07,'sine',45);return;}
    if(kind==='deal'){for(let i=0;i<4;i++){noise(i*.065,.09,.28,2200,1100);tone(350+i*40,i*.065,.045,.035,'triangle');}return;}
    if(kind==='flip'){noise(0,.18,.28,850,3400);tone(1200,.11,.18,.06,'sine',820);return;}
    if(kind==='play'){noise(0,.12,.58,1500,360);tone(185,0,.16,.18,'triangle',58);noise(.045,.07,.25,2800,850);return;}
    if(kind==='place'){noise(0,.07,.3,1900,550);tone(240,0,.09,.09,'triangle',90);return;}
    if(kind==='seal'){noise(0,.1,.42,1800,380);tone(160,0,.2,.16,'triangle',55);[784,1175].forEach((f,i)=>tone(f,.045+i*.045,.23,.05));return;}
    if(kind==='bomb'||kind==='rocket'){noise(0,.75,.9,2800,70);tone(95,0,.9,.38,'triangle',20);noise(.17,.6,.35,450,90);if(kind==='rocket')noise(0,1,.4,100,5000);return;}
    if(kind==='plane'){noise(0,.9,.4,180,2400);tone(90,0,1,.12,'sawtooth',320);return;}
    if(kind==='pass'){tone(330,0,.10,.05,'sine',240);return;}
    if(kind==='charge'){noise(0,.48,.16,250,4200);[220,330,440].forEach((f,i)=>tone(f,i*.07,.4,.035,'sine',f*2));return;}
    if(kind==='clash'){noise(0,.3,.65,3200,260);tone(110,0,.38,.23,'triangle',30);[1046,1568,2093].forEach((f,i)=>tone(f,.08+i*.035,.45,.05));return;}
    if(kind==='score'){[988,1318,1568].forEach((f,i)=>tone(f,i*.075,.22,.07));return;}
    if(/^score[123]$/.test(kind)){const tier=Number(kind.slice(-1)),root=[880,988,1175][tier-1];[root,root*1.25,root*1.5,root*2].forEach((f,i)=>tone(f,i*.055,.24,.055+tier*.012,'triangle'));if(tier>1)noise(.08,.18,.08*tier,1900,4200);return;}
    if(kind==='surge'){noise(0,.72,.5,3400,120);tone(78,0,.85,.3,'triangle',28);[392,523,659,784,1046,1318,1568].forEach((f,i)=>{tone(f,i*.075,.55,.075,'triangle',f*1.12);if(i>3)tone(f*2,i*.075,.32,.028);});return;}
    if(kind==='lose'){[392,330,262].forEach((f,i)=>tone(f,i*.14,.4,.09,'triangle'));return;}
    if(kind==='ascend'){noise(0,1.1,.25,200,4500);[392,523,659,784,1046,1318].forEach((f,i)=>{tone(f,i*.11,.85,.09);tone(f*2,i*.11,.5,.025);});return;}
    if(kind==='win'){[523,659,784,1046,784,1046,1318].forEach((f,i)=>tone(f,i*.115,.65,.09,'triangle'));[262,330,392].forEach(f=>tone(f,.5,1.1,.065));return;}
  }
  function stop(){for(const n of nodes){try{n.stop();}catch{}}nodes.clear();}
  window.ParlorSound={play,stop,set(on){enabled=!!on;if(!on)stop();},duck(on){if(!ctx||!master)return;const t=ctx.currentTime;master.gain.cancelScheduledValues(t);master.gain.setValueAtTime(master.gain.value,t);master.gain.linearRampToValueAtTime(on?.34:.55,t+(on?.035:.16));},unlock:ready,context(){return ready()?ctx:null;},output(){return ready()?limiter:null;}};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
})();
