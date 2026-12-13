(function(){
  'use strict';
  var phase='entry',done=false,failed=false;
  var text=document.getElementById('boot-state');
  function fail(event){
    if(done||failed||!text)return;
    failed=true;
    var line=event&&event.lineno;
    var version=window.DouxianConfig&&window.DouxianConfig.version;
    text.textContent='启动未完成 · '+(version?version+' / ':'')+phase+(line?' / '+line:'');
    text.parentNode.className='boot-failed';
  }
  var timer=setTimeout(fail,6000);
  window.addEventListener('error',fail);
  function loadVoice(){
    // Both scripts are optional. The second extends the first one's table.
    var base=document.createElement('script');
    base.src='./voice-data.js';
    base.onload=function(){
      if(!window.ParlorVoiceData)return;
      var extra=document.createElement('script');
      extra.src='./voice-realm-data.js';
      document.head.appendChild(extra);
    };
    document.head.appendChild(base);
  }
  window.ParlorBoot={
    step:function(name){phase=name;},
    ready:function(){
      if(done)return;
      done=true;
      clearTimeout(timer);
      window.removeEventListener('error',fail);
      requestAnimationFrame(function(){setTimeout(loadVoice,0);});
    }
  };
})();
