/* The six settled comparisons are partitioned here, never recalculated. */
(function(){
  'use strict';
  const sheet=new Image();sheet.src='./fighters.webp';
  const adepts=new Image();adepts.src='./adepts.webp';
  const colors=['#ffcc64','#65ffd4','#8ddaff','#e6a6ff'];
  const tau=2*Math.PI,clamp=v=>Math.max(0,Math.min(1,v));
  function plan(r,z,group){
    const out=[];
    r.pairs.forEach(pair=>{
      const d=pair.diffs[z],winner=d>0?pair.p:d<0?pair.q:-1;
      const info=winner<0?null:ParlorFX.spellInfo(r.values[winner][z].label,z);
      let action=group&&info&&info.level>=2&&out.find(a=>a.winner===winner);
      if(!action){action={winner,info,targets:[],net:[null,null,null,null],pairs:[]};out.push(action);}
      action.pairs.push(pair);
      action.net[pair.p]=(action.net[pair.p]||0)+d;
      action.net[pair.q]=(action.net[pair.q]||0)-d;
      if(winner>=0)action.targets.push(winner===pair.p?pair.q:pair.p);
    });
    return out;
  }
  // [duration in ms, fraction at contact, spell colour]
  const styles={single:[510,.43,'#ffe5bc'],pair:[660,.41,'#60f8f2'],'two-pairs':[740,.44,'#99c4ff'],triple:[910,.51,'#c9a0ff'],straight:[890,.42,'#69daff'],flush:[970,.48,'#ff94bf'],fullhouse:[1130,.53,'#ffb96d'],four:[1240,.57,'#ff734e'],'straight-flush':[1370,.54,'#ffd153']};
  function profile(a){return styles[a.info?.key]||styles.single;}
  function duration(a){return a.winner<0?420:Math.round((profile(a)[0]+Math.max(0,a.targets.length-1)*105)*(a.net[0]===null?.76:1));}
  function impact(a){return profile(a)[1];}
  function mount(arena,a,z,values,ms,animate,paused,offset,party){
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d');
    canvas.className='battle-stage';canvas.width=920;canvas.height=756;
    canvas.setAttribute('aria-hidden','true');arena.appendChild(canvas);
    ctx.scale(2,2);ctx.imageSmoothingEnabled=false;
    const w=a.winner,targets=a.targets,level=a.info?.level||0,key=a.info?.key||'single';
    const points=[[230,251],[61,189],[230,133],[399,189]],color=colors[w]||'#f7efcf';
    const contact=impact(a),ink=key==='single'?['#9ffff1','#d7bcff','#ffd583'][z]:key==='pair'?['#60f8f2','#baabff','#ffca70'][z]:profile(a)[2];
    const start=performance.now()-(offset||0)*ms,multi=targets.length>1;
    function ring(x,y,r,h,c,l=1){ctx.strokeStyle=c;ctx.lineWidth=l;ctx.beginPath();ctx.ellipse(x,y,r,h,0,0,tau);ctx.stroke();}
    function dot(x,y,r,c){ctx.fillStyle=c;ctx.beginPath();ctx.arc(x,y,r,0,tau);ctx.fill();}
    function line(x,y,X,Y,c,l){ctx.strokeStyle=c;ctx.lineWidth=l;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke();}
    function seal(x,y,p,t){
      const c=colors[p],k=ParlorFX.spellInfo(values[p][z].label,z)?.key;
      const count=({'pair':2,'two-pairs':4,triple:3,straight:5,flush:6,fullhouse:5,four:4,'straight-flush':8})[k]||1;
      ctx.save();ctx.translate(x,y);ctx.rotate(t*tau*.45);ctx.shadowColor=c;ctx.shadowBlur=8;
      dot(0,0,8,'#102438');ring(0,0,9,9,c);dot(0,0,2,'#fffbe7');
      for(let i=0;i<count;i++){ctx.rotate(tau/count);if(k==='four'||k==='straight')line(3,0,11,0,c,1.6);else dot(6,0,1.65,c);}
      if(k==='fullhouse'||k==='straight-flush')ring(0,0,12,12,c);ctx.restore();
    }
    // Render the engraved floor once per encounter. The characters and magic
    // move independently above it, with no full-screen filters.
    const stone=document.createElement('canvas');
    stone.width=920;stone.height=756;
    const floor=stone.getContext('2d'),rune=['#8cead7','#acbdff','#ffda85'][z];
    floor.scale(2,2);floor.translate(230,195);floor.scale(1,.446);
    const depth=floor.createRadialGradient(0,0,5,0,0,225);
    depth.addColorStop(0,['#114850','#322758','#54364d'][z]);
    depth.addColorStop(.73,['#123c47','#262342','#44273d'][z]);depth.addColorStop(1,'#08182b');
    function circle(r,c,l){
      floor.beginPath();floor.arc(0,0,r,0,tau);floor.strokeStyle=c;floor.lineWidth=l;floor.stroke();
    }
    for(let j=4;j>=0;j--){
      floor.save();floor.translate(0,j*7);
      circle(217,j%2?rune+'66':'#092034',2);
      floor.fillStyle=j?'#071829':depth;floor.fill();floor.restore();
    }
    for(const r of [211,190,186,127,61,56])circle(r,rune+'6a',r===186?2:1.25);
    floor.strokeStyle=rune+'65';floor.lineWidth=1.4;
    for(let i=0;i<12;i++){
      floor.rotate(tau/12);
      floor.beginPath();floor.moveTo(180,0);floor.bezierCurveTo(134,1,103,49,57,0);floor.bezierCurveTo(103,-49,134,-1,180,0);floor.closePath();floor.stroke();
      floor.fillStyle=rune+'16';floor.fill();
      floor.beginPath();floor.moveTo(181,0);floor.lineTo(170,6);floor.lineTo(151,0);floor.lineTo(170,-6);floor.closePath();floor.fillStyle=rune+'9a';floor.fill();
      for(let j=0;j<5;j++){
        floor.rotate(tau/60);floor.fillStyle=j===4?rune:rune+'80';floor.fillRect(192,-1.5,j===4?16:7,3);
      }
      floor.rotate(-tau/12);
    }
    floor.fillStyle=rune+'9a';floor.font='bold 52px serif';floor.textAlign='center';floor.fillText(['凡','灵','仙'][z],0,18);
    function paint(now){
      if(!canvas.isConnected||document.hidden||arena.closest('.scene-paused')&&!paused)return;
      const progress=paused?(offset??contact):animate?clamp((now-start)/ms):contact;
      const hold=animate?Math.min(.09,(multi?78:level>=2?55:30)/ms):0;
      const t=progress<contact?.46*progress/contact:.46+Math.max(0,progress-contact-hold)*.54/(1-contact-hold);
      ctx.clearRect(0,0,460,378);
      const hit=clamp((t-.46)/.26),kick=Math.sin(hit*Math.PI);
      // Wind-up, directional dash, contact, recoil. All poses seek from the same beat.
      const ease=q=>1-(1-clamp(q))**3;
      const rush=ease((t-.155)/.165)*(1-ease((t-.62)/.37));
      const cue=clamp(t/.17),wind=Math.sin(cue*Math.PI);
      const impulse=Math.sin(Math.PI*ease((t-.46)/.355));
      const focus=targets.length===1?points[targets[0]]:[230,189];
      const pos=points.map(([x,y],p)=>{
        if(w<0)return [x,y];
        const [tx,ty]=p===w?focus:points[w],d=Math.max(1,Math.hypot(tx-x,ty-y));
        const push=p===w?Math.min(d*.33,level>=2?43:25)*rush-7*wind:targets.includes(p)?-(10+level*2.5)*impulse:0;
        return [x+(tx-x)/d*push,y+(ty-y)/d*push-(p===w?rush*5:targets.includes(p)?impulse*5:0)];
      });
      ctx.save();
      ctx.globalAlpha=.91;
      ctx.drawImage(stone,0,0,460,378);
      ctx.restore();
      function glow(x,y,r,c,power){
        if(power<=0)return;
        const g=ctx.createRadialGradient(x,y,0,x,y,r);
        g.addColorStop(0,'#ffffef');g.addColorStop(.3,c+'cf');g.addColorStop(1,c+'00');
        ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=clamp(power);
        ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);ctx.restore();
      }
      if(w>=0&&(animate||paused)){
        const [x,y]=pos[w];
        glow(x,y-6,62+level*4,color,.2+.48*rush);
        const strength=clamp((t-.402)/.058)*(1-clamp((t-.46)/.22));
        for(const p of targets)glow(...pos[p],51+level*3,ink,strength*.95);
      }
      if(animate||paused){
        ctx.save();
        for(let i=0;i<15;i++){
          const f=(i*.381+t*.51)%1;
          ctx.globalAlpha=.78*Math.sin(f*Math.PI);
          const x=32+(i*71)%395+Math.cos(i+f*5)*9,y=216+Math.sin(i*3.8)*56-f*78;
          if(z===1)line(x,y,x+3,y-6,rune,1.5);else dot(x,y,z===2?2:1.3,rune);
        }
        if(level>1&&t>=.46&&t<.84){
          const wave=(t-.46)/.38;
          ctx.globalAlpha=(1-wave)*.85;
          ring(230,195,70+wave*149,28+wave*68,ink,3);
          ring(230,195,66+wave*139,25+wave*65,'#fff5d9',1);
        }
        ctx.restore();
      }
      if(animate&&w>=0&&t<.46){
        const q=t/.46,[cx,cy]=pos[w];
        ctx.save();ctx.globalAlpha=Math.sin(q*Math.PI);
        const r=40-24*q;ring(cx,cy,r,r,ink,2);
        for(let j=0;j<6+level;j++){
          const b=j*tau/(6+level)+q*2;
          line(cx+(r+10)*Math.cos(b),cy+(r+10)*Math.sin(b),cx+r*Math.cos(b),cy+r*Math.sin(b),ink,2);
        }ctx.restore();
      }
      pos.forEach(([x,y],p)=>{
        const cast=p===w,damaged=targets.includes(p),c=colors[p];
        const frame=cast?(t<.18?1:t<.79?2:0):damaged&&t>=.46&&t<.78?3:w<0&&a.net[p]!==null?1:0;
        const size=cast?96:84;
        ctx.save();ctx.translate(x,y);ctx.shadowColor=c;ctx.shadowBlur=cast?12:4;
        ctx.fillStyle='#030c18a8';ctx.beginPath();ctx.ellipse(0,32,30,7,0,0,tau);ctx.fill();
        ring(0,32,30,7,c,cast?2:1);if(z)ring(0,32,36,10,c);
        if(z===2){ctx.globalAlpha=.55;ring(0,-3,32,32,c);ctx.globalAlpha=1;}
        ctx.shadowBlur=0;
        const face=cast&&targets.length===1?points[targets[0]][0]:230;
        const dir=x===face?(p===2?-1:1):x<face?1:-1;
        ctx.scale(dir,1);
        if(animate&&cast)ctx.rotate(-.15*Math.sin(Math.PI*clamp(t/.19))+.08*rush);
        if(animate&&damaged)ctx.rotate(-.21*impulse);
        const id=party?.[p],art=id>=3?adepts:sheet,row=id==null?p:id>=3?id-3:id+1;
        if(art.naturalWidth){
          if(cast&&rush>0&&(animate||paused)){
            // Motion trail points back along the actual line of travel.
            for(let j=2;j>=1;j--){
              ctx.save();ctx.globalAlpha=(3-j)*.095*rush;
              ctx.translate((points[p][0]-x)*dir*j*.42,(points[p][1]-y)*j*.42);
              ctx.drawImage(art,frame*160+1,row*160+1,158,158,-size/2,35-size,size,size);
              ctx.restore();
            }
          }
          ctx.drawImage(art,frame*160+1,row*160+1,158,158,-size/2,35-size,size,size);
        }
        seal(cast?24:18,-5,p,t);ctx.restore();
      });
      function strike(from,to,kind){
        const [x,y]=from,[X,Y]=to,L=Math.hypot(X-x,Y-y);
        const u=clamp((t-.19)/.27),v=u*u*(2-u),end=L*v;
        const gold='#fff5ca',c=ink;
        ctx.save();ctx.translate(x,y);ctx.rotate(Math.atan2(Y-y,X-x));
        ctx.globalAlpha=clamp((.79-t)/.27)*clamp((t-.14)/.08);
        ctx.shadowColor=c;ctx.shadowBlur=6;
        function ribbon(curve,width,hue){
          const start=Math.max(0,v-(kind==='single'?.68:.97));
          ctx.beginPath();
          for(let i=0;i<=25;i++){
            const q=start+(v-start)*i/25;
            ctx.lineTo(L*q,curve(q)+i*width/25);
          }
          for(let i=25;i>=0;i--){
            const q=start+(v-start)*i/25;
            ctx.lineTo(L*q,curve(q)-i*width/25);
          }
          ctx.closePath();ctx.fillStyle=hue;ctx.fill();
        }
        function star(px,py,r,theta){
          ctx.save();ctx.translate(px,py);ctx.rotate(theta);ctx.beginPath();
          for(let j=0;j<8;j++){const h=j%2?r*.24:r;ctx.lineTo(h*Math.cos(j*tau/8),h*Math.sin(j*tau/8));}
          ctx.closePath();ctx.fillStyle=c;ctx.fill();dot(0,0,r*.22,gold);ctx.restore();
        }
        function blade(px,py,angle,len){
          ctx.save();ctx.translate(px,py);ctx.rotate(angle);
          ctx.beginPath();ctx.moveTo(0,0);ctx.lineTo(-len,3);ctx.lineTo(-len-8,0);ctx.lineTo(-len,-3);ctx.closePath();
          ctx.fillStyle=c;ctx.fill();line(-len,0,-3,0,gold,1.5);line(-len,-6,-len,6,gold,2);ctx.restore();
        }
        if(kind==='pair'||kind==='two-pairs'){
          for(let j=0;j<(kind==='pair'?2:4);j++){
            const d=(j%2?1:-1)*(j<2?24:41);
            const arc=q=>d*Math.sin(Math.PI*q);
            ribbon(arc,3.1,j<2?c:gold);ribbon(arc,1.25,'#fffce9');
            const cy=arc(v);
            star(end,cy,11,t*9);
            if(j<2){
              ctx.save();ctx.translate(end,cy);ctx.rotate(t*6+j*Math.PI);
              ctx.strokeStyle=gold;ctx.lineWidth=2.25;ctx.beginPath();ctx.arc(0,0,13,.15,3);ctx.stroke();
              ctx.restore();
            }
          }
        }else if(kind==='triple'){
          for(let j=0;j<3;j++){
            const b=t*4+j*tau/3,r=12+20*v;
            const px=end+r*Math.cos(b),py=r*Math.sin(b);
            line(px,py,end+r*Math.cos(b+tau/3),r*Math.sin(b+tau/3),c,2);
            ring(px,py,9,9,c,2);star(px,py,6,-b);
          }
          if(u===1)line(L,-36,L,36,gold,3);
        }else if(kind==='straight'){
          for(let j=-2;j<=2;j++){
            const q=clamp(v*1.32-Math.abs(j)*.16),h=j*(18-q*11),px=L*q;
            line(Math.max(0,px-72),h*1.45,px,h,c,1.5);
            blade(px,h,-j*.12,25+z*4);
          }
        }else if(kind==='flush'){
          for(let j=0;j<18;j++){
            const q=clamp(v*1.45-j*.026),r=14+17*q,b=j*2.4+t*6;
            ctx.save();ctx.translate(L*q+r*Math.cos(b),r*Math.sin(b));ctx.rotate(b);
            ctx.fillStyle=j%3?c:gold;ctx.beginPath();ctx.ellipse(0,0,8,3,0,0,tau);ctx.fill();ctx.restore();
          }
        }else if(kind==='fullhouse'){
          for(let j=0;j<2;j++){
            const r=24+j*10;
            ring(end,0,r,r,j?gold:c,2);
            for(let i=0;i<3-j;i++){const b=(j?-1:1)*t*8+i*tau/(3-j);star(end+r*Math.cos(b),r*Math.sin(b),11,b);}
          }
          if(u===1){ring(end,0,41,41,c);line(end-36,0,end+36,0,gold,2);}
        }else if(kind==='four'){
          ctx.translate(L,0);ctx.rotate(Math.PI/4+.4*(1-u));
          const r=24+18*(1-v);
          ctx.strokeStyle=c;ctx.lineWidth=3;ctx.strokeRect(-r,-r,2*r,2*r);
          for(let i=0;i<4;i++){ctx.rotate(tau/4);blade(46*(1-v),0,Math.PI,33);}
          if(u===1){ctx.fillStyle=gold;ctx.font='bold 22px serif';ctx.rotate(-Math.PI/4);ctx.fillText('镇',-11,8);}
        }else if(kind==='straight-flush'){
          // A flame crest and paired streaming whiskers follow the spirit dragon.
          function bend(q){return Math.sin(q*9-t*6)*Math.sin(q*Math.PI)*(18+z*5);}
          ribbon(bend,7,c);ribbon(bend,3.5,gold);
          ribbon(q=>bend(q)+Math.sin(q*13+t*3)*7,1.2,'#fffaaf');
          for(let i=3;i<32;i+=3){
            const q=v*i/32,h=bend(q),r=1+i*.14;
            ctx.beginPath();ctx.moveTo(L*q,h-r);ctx.lineTo(L*q-9,h-r-8);ctx.lineTo(L*q-7,h+r);ctx.fillStyle=gold;ctx.fill();
          }
          ctx.translate(end,bend(v));ctx.rotate(Math.atan2(bend(v)-bend(v-.04),L*.04));
          for(const side of [-1,1]){
            line(0,side*3,-17,side*14,gold,3);line(-8,side*8,-9,side*15,c,2);
            ctx.beginPath();ctx.moveTo(7,side*3);ctx.quadraticCurveTo(3,side*20,-26,side*9);ctx.strokeStyle=c;ctx.lineWidth=1.4;ctx.stroke();
          }
          ctx.fillStyle=c;ctx.fillRect(-5,-7,13,14);ctx.fillRect(6,-4,8,8);
          dot(3,-3,2,'#42263a');dot(3,3,2,'#42263a');
        }else{
          const arc=q=>Math.sin(q*Math.PI)*(z===1?23:-13);
          ribbon(arc,4,c);ribbon(arc,1.6,'#ffffed');
          ctx.translate(end,arc(v));ctx.rotate(Math.atan2(arc(v)-arc(v-.08),L*.08));
          ctx.fillStyle=gold;ctx.beginPath();ctx.moveTo(7,0);ctx.lineTo(-15,7);ctx.lineTo(-9,0);ctx.lineTo(-15,-7);ctx.closePath();ctx.fill();
          star(0,0,9,t*8);
        }
        ctx.restore();
        if(t>=.46&&t<.64){
          const f=1-clamp((t-.46)/.18);
          ctx.save();ctx.translate(X,Y);ctx.rotate(Math.atan2(Y-y,X-x)+.57);
          ctx.globalAlpha=f;ctx.shadowColor=ink;ctx.shadowBlur=7;
          for(let j=0;j<7;j++){
            const len=(j%2?17:25)+level*3+(1-f)*10;
            ctx.rotate(tau/7);ctx.beginPath();ctx.moveTo(5,-2.5);ctx.lineTo(len,0);ctx.lineTo(5,2.5);ctx.fillStyle=j%2?ink:'#fff9d2';ctx.fill();
          }
          star(0,0,13+level,0);ctx.restore();
        }
        if(hit>0&&hit<1){
          ctx.save();ctx.globalAlpha=1-hit;ring(X,Y,8+hit*32,8+hit*32,ink,2);
          for(let j=0;j<8+level*2;j++){const angle=j*2.4,d=12+hit*(22+j%4*6);line(X+Math.cos(angle)*d,Y+Math.sin(angle)*d,X+Math.cos(angle)*(d+6),Y+Math.sin(angle)*(d+6),ink,2);}
          ctx.restore();
        }
      }
      // The sigils follow the settled targets and the same clock as the hit.
      // Seeking, pausing and skipping never schedule a second animation.
      function gather(){
        if(t<=.54||t>=1||level<1)return;
        const [X,Y]=pos[w],endY=Y-8;
        ctx.save();
        ctx.globalCompositeOperation='lighter';
        for(let i=0;i<targets.length;i++){
          const [x,y]=pos[targets[i]],dx=X-x,dy=endY-y;
          const length=Math.max(1,Math.hypot(dx,dy));
          const bend=(i===1?-1:1)*Math.min(38,length*.21);
          const time=clamp((t-.54-i*.027)/.335);
          if(!time||time>=1)continue;
          const n=level>1?9:5;
          for(let j=n;j>=0;j--){
            const u=time-.025*j;
            if(u<=0)continue;
            const h=4*u*(1-u)*bend/length;
            const px=x+dx*u-dy*h,py=y+dy*u+dx*h;
            ctx.globalAlpha=(1-j/(n+1))*.84;
            dot(px,py,j?2.5-j*1.7/n:3.4,j?rune:'#fff5ca');
            if(!j)glow(px,py,13,rune,.5);
          }
        }
        const close=clamp((t-.815)/.185);
        if(close>0){
          ctx.globalAlpha=Math.sin(Math.PI*close)*.8;
          ring(X,endY,10+close*22,7+close*16,rune,multi?2.3:1.3);
          glow(X,endY,multi?39:25,rune,ctx.globalAlpha*.48);
        }
        ctx.restore();
      }
      if(animate||paused){
        if(w>=0){targets.forEach(p=>strike(pos[w],pos[p],key));gather();}
        else a.net.forEach((v,p)=>{if(v===0)strike(pos[p],[230,189],'single');});
      }
      if(animate&&!paused&&t<1||!sheet.complete||party&&!adepts.complete)requestAnimationFrame(paint);
    }
    paint(start+(offset||0)*ms);
  }
  window.ParlorBattle={plan,duration,impact,mount};
})();
