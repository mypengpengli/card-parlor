'use strict';
// Produce the exact release bytes for build, screenshots and pre-upload verification.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const esbuild=require('esbuild'),acorn=require('acorn');
const src=path.join(__dirname,'../src');
const read=name=>fs.readFileSync(path.join(src,name));
function payload(){
  const files=fs.readdirSync(src).sort();
  const deferred=new Set(['voice-data.js','voice-realm-data.js']);
  const embedded=new Set();
  let html=read('index.html').toString('utf8');
  // The very first frame has no requests for JS, CSS or speech data.
  html=html.replace(/<link rel="stylesheet" href="\.\/([a-z-]+\.css)">/g,(_,name)=>{
    embedded.add(name);
    const css=read(name).toString('utf8');
    assert(!/<\/style/i.test(css));
    return '<style>'+css+'</style>';
  });
  html=html.replace(/<script src="\.\/([a-z-]+\.js)"><\/script>/g,(_,name)=>{
    embedded.add(name);
    const source=read(name).toString('utf8');
    const js=name==='boot.js'?source:esbuild.transformSync(source,{
      target:'es2017',charset:'utf8',minifyWhitespace:true,minifyIdentifiers:true,legalComments:'none'
    }).code;
    assert(!/<\/script/i.test(js));
    acorn.parse(js,{ecmaVersion:name==='boot.js'?5:2017});
    const phase=name==='boot.js'?'':'<script>window.ParlorBoot.step("'+name.slice(0,-3)+'")</script>';
    return phase+'<script data-unit="'+name+'">'+js+'</script>';
  });
  assert(embedded.has('boot.js')&&embedded.has('app.js'));
  const data={};
  for(const file of files){
    if(embedded.has(file))continue;
    if(/\.(css|js)$/.test(file))assert(deferred.has(file),'Unreferenced file '+file);
    data['douxian/'+file]=file==='index.html'?Buffer.from(html):read(file);
  }
  return data;
}
function verifyPayload(zip){
  const expected=payload();
  assert.deepEqual(Object.keys(zip).sort(),Object.keys(expected).sort(),'包文件列表已变化，请重新构建');
  for(const [name,b] of Object.entries(expected))assert(b.equals(zip[name]),'包与源码不一致 '+name);
}
module.exports={payload,verifyPayload};
