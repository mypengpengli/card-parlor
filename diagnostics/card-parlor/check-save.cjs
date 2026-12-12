const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const path=process.argv[2]||'card-parlor';
const code=fs.readFileSync(path+'/save.js','utf8');
const v1=JSON.stringify({v:1,prefs:{voice:false},history:[{mode:'realm',score:47}],ddHistory:[{mode:'dd',score:10}]});
function fixture({version=9533,legacy=v1,native='',error='',supports=true}={}){
  const calls=[];let pending=0;
  const P={
    ready:Promise.resolve(),version:()=>version,supports:()=>supports,
    async call(name,options){
      assert.equal(options.key,'card-parlor-save-v1');calls.push(name);
      if(error===name)throw Error('IO failure');
      if(name==='getStorage')return {data:native};
      assert.equal(++pending,1);await new Promise(r=>setTimeout(r,10));pending--;
      native=error==='mismatch'?'':options.data;
      return {errMsg:error==='badAck'?'setStorage:fail':'setStorage:ok'};
    }
  };
  const localStorage={getItem(){calls.push('legacy:get');return legacy},setItem(k,d){calls.push('legacy:set');legacy=d},removeItem(k){assert.equal(k,'card-parlor-save-v1');calls.push('legacy:remove');legacy=null}};
  const w={ParlorPlatform:P,localStorage};w.window=w;
  vm.runInNewContext(code,w);
  return {S:w.ParlorSave,calls,legacy:()=>legacy,native:()=>native};
}
(async()=>{
  for(const config of [{version:0},{supports:false},{error:'getStorage'},{native:'bad json'}]){
    const f=fixture(config);assert.equal(await f.S.load(),null);
    await f.S.save({v:1});assert(f.S.notice());assert(!f.calls.includes('legacy:get'));assert(!f.calls.includes('setStorage'));
  }
  for(const error of ['badAck','mismatch','setStorage']){
    const f=fixture({error});assert.equal((await f.S.load()).history[0].score,47);
    assert.equal(f.legacy(),v1);assert(f.S.notice());await f.S.save({v:1});
    assert.equal(f.calls.filter(x=>x==='setStorage').length,1);
  }
  const current=fixture({native:'{"v":1,"history":[]}'});
  assert.equal((await current.S.load()).history.length,0);assert.deepEqual(current.calls,['getStorage']);
  const old=fixture({version:9459});await old.S.load();await old.S.save({v:1});
  assert.deepEqual(old.calls,['legacy:get','legacy:set']);
  const f=fixture();await f.S.load();assert.equal(f.legacy(),null);assert.equal(f.native(),v1);
  assert.deepEqual(f.calls,['getStorage','legacy:get','setStorage','getStorage','legacy:get','legacy:remove']);
  const writes=[1,2,3,4].map(step=>f.S.save({v:1,step}));await Promise.all(writes);assert.equal(JSON.parse(f.native()).step,4);
  const fail=fixture({legacy:null,error:'setStorage'});await fail.S.load();await fail.S.save({v:1});
  assert(fail.S.notice());assert.equal(fail.legacy(),null);
  console.log('PASS storage migration, native priority, failures, legacy compatibility and serialized writes');
})().catch(e=>{console.error(e);process.exitCode=1;});
