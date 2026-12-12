// The v1 key held one device-local snapshot for the two tables, their
// histories and preferences. Never merge an old browser copy over native data.
(function(){
  'use strict';
  const P=window.ParlorPlatform,key='card-parlor-save-v1';
  let mode='memory',writing=false,latest=null,confirmed=null,problem='',listener=null;
  function status(message){
    if(message===problem)return;
    problem=message;
    if(listener)listener(problem);
  }
  function parse(raw){
    if(raw===null||raw==='')return null;
    if(typeof raw!=='string')throw Error('Invalid save');
    const s=JSON.parse(raw);
    if(!s||typeof s!=='object'||Array.isArray(s)||s.v!=null&&s.v!==1)throw Error('Unsupported save');
    for(const k of ['history','ddHistory']){
      if(s[k]!=null&&!Array.isArray(s[k]))throw Error('Invalid history');
    }
    for(const g of [s.active,s.dd]){
      if(!g)continue;
      if(!Array.isArray(g.hands)||!['realm','dd'].includes(g.mode))throw Error('Invalid game');
      if(g.mode==='realm'&&(!Array.isArray(g.results)||!Array.isArray(g.boards)||!Array.isArray(g.locked)))throw Error('Invalid board');
    }
    return s;
  }
  async function read(){
    const value=await P.call('getStorage',{key});
    if(!value||!(value.data===null||typeof value.data==='string'))throw Error('No storage response');
    return value.data;
  }
  async function write(data){
    const r=await P.call('setStorage',{key,data});
    if(r?.errMsg!=='setStorage:ok')throw Error('Unconfirmed write');
  }
  async function load(){
    await P.ready;
    const version=P.version();
    if(!version){status('未识别客户端版本，本次进度仅在当前页面保留');return null;}
    try{
      if(version<9460){
        const old=parse(localStorage.getItem(key));
        mode='legacy';return old;
      }
      if(!P.supports('getStorage',9460)||!P.supports('setStorage',9460)){
        status('设备暂不支持存档，本次进度仅在当前页面保留');return null;
      }
      const raw=await read();
      const native=parse(raw);
      if(native){mode='native';confirmed=raw;return native;}
      // This is the only legacy read on a supported client. Keep the original
      // on any error, including a successful call with mismatched read-back.
      const previous=localStorage.getItem(key);
      const old=parse(previous);
      if(old){
        const upgraded=JSON.stringify({...old,v:1});
        try{
          await write(upgraded);
          if(await read()!==upgraded)throw Error('Save verification failed');
          confirmed=upgraded;
        }catch{
          status('旧进度已读取，转存未确认。请重新打开后再试');return old;
        }
        try{if(localStorage.getItem(key)===previous)localStorage.removeItem(key);}catch{}
      }
      mode='native';return old;
    }catch{
      status('存档读取失败，已保护原存档。本次进度仅在当前页面保留');return null;
    }
  }
  // Serialize bridge writes. Only the newest snapshot matters while a write
  // is in flight, including a pause or a switch to the other table.
  async function drain(){
    if(writing)return;
    writing=true;
    try{
      while(latest!==null){
        const next=latest;latest=null;
        if(confirmed===next&&!problem)continue;
        try{
          if(mode==='native')await write(next);
          else localStorage.setItem(key,next);
          confirmed=next;status('');
        }catch{
          confirmed=null;
          status('进度尚未保存，下一次操作会重试');
        }
      }
    }finally{writing=false;}
  }
  function save(data){
    if(mode==='memory')return;
    try{latest=JSON.stringify(data);return drain();}
    catch{status('进度尚未保存，请勿关闭页面');}
  }
  window.ParlorSave={load,save,notice:()=>problem,onStatus(fn){listener=fn;}};
})();
