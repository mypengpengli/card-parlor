/* Presentation only: timings are ms; distances are logical stage pixels. */
(function(){
  'use strict';
  const config={open:650,rank:500,myDuel:820,otherDuel:430,zone:1050,bonus:1900,drop:260};
  function summary(r,z){let streak=0,wins=0;for(let i=0;i<=z;i++){if(r.zoneDeltas[i][0]>0){streak++;wins++;}else streak=0;}return {streak,wins,net:r.zoneDeltas[z][0]};}
  function duration(q){if(q.bonus)return q.r.pairs.some(pair=>pair.sweep!==null)?config.bonus:620;if(q.beat===0)return config.open;if(q.beat===1)return config.rank;if(q.beat===8)return config.zone;const pair=q.r.pairs[q.beat-2];return pair&&(pair.p===0||pair.q===0)?config.myDuel:config.otherDuel;}
  function land(el,strong){if(!el||!el.animate)return;el.animate([{boxShadow:'inset 0 0 0 2px #ffe3a3,0 0 '+(strong?28:12)+'px #f1c46699',filter:'brightness(1.3)'},{boxShadow:'inset 0 0 0 0 transparent,0 0 0 transparent',filter:'brightness(1)'}],{duration:config.drop,delay:config.drop,easing:'ease-out'});}
  window.ParlorFeel={config,summary,duration,land};
})();
