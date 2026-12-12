(function(){
  'use strict';
  const shell=document.getElementById('shell');let nativeInsets=null,reading=false;
  function fit(){
    const w=document.documentElement.clientWidth,h=window.innerHeight,rotated=h>w;
    const safe=getComputedStyle(document.body);
    const top=Math.max(parseFloat(safe.paddingTop)||0,nativeInsets?nativeInsets.top:0),bottom=Math.max(parseFloat(safe.paddingBottom)||0,nativeInsets?nativeInsets.bottom:0);
    const left=Math.max(parseFloat(safe.paddingLeft)||0,nativeInsets?nativeInsets.left:0),right=Math.max(parseFloat(safe.paddingRight)||0,nativeInsets?nativeInsets.right:0);
    const aw=rotated?Math.max(1,h-top-bottom):Math.max(1,w-left-right),ah=rotated?Math.max(1,w-left-right):Math.max(1,h-top-bottom);
    const scale=Math.min(aw/960,ah/540);
    shell.style.width=aw/scale+'px';shell.style.height=ah/scale+'px';
    shell.style.left=(rotated?w-right:left)+'px';shell.style.top=top+'px';
    shell.style.transform=(rotated?'rotate(90deg) ':'')+'scale('+scale+')';
    window.ParlorStage={scale,rotated};
  }
  async function readNative(){if(reading||!window.ParlorPlatform.supports('getWindowInfo',9490))return;reading=true;try{const info=await window.ParlorPlatform.call('getWindowInfo'),a=info.safeArea,w=info.windowWidth,h=info.windowHeight;if(a&&w>0&&h>0&&Math.abs(w-document.documentElement.clientWidth)<3&&Math.abs(h-window.innerHeight)<3){nativeInsets={top:Math.max(0,Number(a.top)||0),bottom:Math.max(0,h-(Number(a.bottom)||h)),left:Math.max(0,Number(a.left)||0),right:Math.max(0,w-(Number(a.right)||w))};const buttons=info.menuButtons||{};Object.keys(buttons).forEach(k=>{const b=buttons[k];if(b&&b.top<80&&b.bottom<h/3)nativeInsets.top=Math.max(nativeInsets.top,b.bottom+6);});fit();}}catch(e){}finally{reading=false;}}
  fit();window.addEventListener('parlor-platform-ready',readNative);readNative();window.addEventListener('resize',()=>{nativeInsets=null;fit();readNative();});if(window.visualViewport)window.visualViewport.addEventListener('resize',fit);
})();
