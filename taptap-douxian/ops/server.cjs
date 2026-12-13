'use strict';
const http=require('node:http'),fs=require('node:fs'),path=require('node:path');
function serve(dir,port=0){
  const types={html:'text/html; charset=utf-8',css:'text/css',js:'text/javascript',svg:'image/svg+xml',webp:'image/webp'};
  const server=http.createServer((req,res)=>{
    const file=req.url.split('?')[0].replace(/^\/(?:douxian\/)?/,'')||'index.html';
    const ext=file.split('.').pop();
    if(!/^[a-z0-9-]+\.[a-z]+$/.test(file)||!types[ext]||!fs.existsSync(path.join(dir,file))){
      res.writeHead(404);res.end();return;
    }
    res.writeHead(200,{'Content-Type':types[ext],'Cache-Control':'no-store'});
    fs.createReadStream(path.join(dir,file)).pipe(res);
  });
  return new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(port,'127.0.0.1',()=>resolve(server));
  });
}
module.exports={serve};
if(require.main===module)serve(path.resolve(__dirname,'../src'),Number(process.env.PORT||8826)).then(s=>{
  const url='http://127.0.0.1:'+s.address().port+'/douxian/';
  console.log(url);
  if(process.argv.includes('--open')&&process.platform==='win32'){
    require('node:child_process').spawnSync('rundll32.exe',['url.dll,FileProtocolHandler',url],{windowsHide:true});
  }
});
