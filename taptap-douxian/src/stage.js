(function(){
  'use strict';
  const shell=document.getElementById('shell');
  let bridgeReady=false;
  function fit(){
    const w=document.documentElement.clientWidth,h=window.innerHeight;
    if(w<1||h<1)return;
    const rotated=h>w,style=getComputedStyle(document.body);
    let top=parseFloat(style.paddingTop)||0,bottom=parseFloat(style.paddingBottom)||0;
    let left=parseFloat(style.paddingLeft)||0,right=parseFloat(style.paddingRight)||0;
    try{
      const info=bridgeReady&&window.tap?.getWindowInfo?.(),area=info?.safeArea;
      // Some hosts return portrait coordinates even in landscape.
      if(area&&Math.abs(info.windowWidth-w)<3&&Math.abs(info.windowHeight-h)<3&&
          area.right<=w+1&&area.bottom<=h+1&&area.right-area.left>w*.6&&area.bottom-area.top>h*.6){
        top=Math.max(top,area.top);bottom=Math.max(bottom,h-area.bottom);
        left=Math.max(left,area.left);right=Math.max(right,w-area.right);
      }
    }catch{}
    const aw=Math.max(1,rotated?h-top-bottom:w-left-right);
    const ah=Math.max(1,rotated?w-left-right:h-top-bottom);
    const scale=Math.min(aw/960,ah/540);
    // Limit the spread of controls on ultra-wide desktop displays.
    const stageWidth=Math.min(aw/scale,1320),stageHeight=Math.min(ah/scale,680);
    const dx=(aw-stageWidth*scale)/2,dy=(ah-stageHeight*scale)/2;
    shell.style.width=stageWidth+'px';shell.style.height=stageHeight+'px';
    shell.style.left=(rotated?w-right-dy:left+dx)+'px';shell.style.top=(top+(rotated?dx:dy))+'px';
    shell.style.transform=(rotated?'rotate(90deg) ':'')+'scale('+scale+')';
    shell.style.setProperty('--host-room',window.tap?Math.min(205,Math.ceil(112/scale))+'px':'0px');
    window.ParlorStage={scale,rotated};
  }
  fit();
  window.addEventListener('resize',fit);
  window.visualViewport?.addEventListener?.('resize',fit);
  window.addEventListener('pageshow',fit);
  requestAnimationFrame(()=>{
    bridgeReady=true;
    fit();
    try{window.tap?.onShow?.(fit);}catch{}
  });
})();
