'use strict';
const cp=require('node:child_process'),path=require('node:path'),fs=require('node:fs');
const win=process.platform==='win32';
const cmd=win?process.execPath:'taptap-cli';
const cli=win?[path.join(process.env.APPDATA,'npm/node_modules/@taptap/cli/scripts/run.js')]:[];
if(win&&!fs.existsSync(cli[0])){
  const found=cp.execFileSync('where.exe',['taptap-cli.cmd'],{encoding:'utf8'}).trim().split(/\r?\n/)[0];
  cli[0]=path.join(path.dirname(found),'node_modules/@taptap/cli/scripts/run.js');
}
function execute(args,visible=false){
  const r=cp.spawnSync(cmd,[...cli,...args],{encoding:'utf8',windowsHide:true,maxBuffer:8*1024**2,stdio:visible?'inherit':'pipe'});
  if(r.error)throw r.error;
  if(visible){if(r.status)throw Error('CLI 执行未完成');return;}
  let j;
  try{j=JSON.parse(r.stdout)}catch{throw Error('CLI 没有返回 JSON，请检查 taptap-cli --version 和登录状态')}
  if(!j.ok||r.status)throw Error(j.error?.message||'操作失败，请检查账号权限、游戏 ID 和 CLI 版本');
  return j.data?.result??j.data;
}
module.exports={execute,win};
