'use strict';
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict');
const {createRequire}=require('node:module'),{createHash}=require('node:crypto'),{Script}=require('node:vm');
const root=path.resolve(__dirname,'../..'),source=path.join(root,'card-parlor');
const deps=createRequire(path.join(root,'taptap-douxian/package.json'));
const esbuild=deps('esbuild'),{zipSync,unzipSync}=deps('fflate');
const {version}=require('../../package.json');
assert.match(version,/^\d+\.\d+\.\d+$/);
const dist=path.join(root,'card-parlor-dist-v'+version);
const stem='斗仙卡-v'+version,delivery=path.join(root,'submission',stem);
const archive=path.join(delivery,stem+'.zip');
const files=require('./files.json'),payload={};
assert.equal(files.length,new Set(files).size);
const speech=new Set(['voice-data.js','voice-realm-data.js']);
const forbidden=/\bfetch\s*\(|XMLHttpRequest|new\s+(?:WebSocket|EventSource|RTCPeerConnection|(?:Shared)?Worker|Function)\b|navigator\.(?:geolocation|clipboard|serviceWorker|bluetooth|usb|hid|serial|credentials|locks)|\beval\s*\(|WebAssembly|window\.(?:open|prompt)\s*\(|location\.(?:href\s*=|assign\s*\()|\.download\s*=|https?:\/\//i;
for(const name of files){
  assert.match(name,/^[a-z0-9-]+\.(js|css|webp|png|svg|html)$/);
  const file=path.join(source,name);
  assert(fs.lstatSync(file).isFile());
  let bytes=fs.readFileSync(file);
  if(name.endsWith('.js')){
    if(!speech.has(name)){
      bytes=Buffer.from(esbuild.transformSync(bytes,{minify:true,target:'chrome61',charset:'utf8'}).code);
    }
    new Script(bytes.toString('utf8'),{filename:name});
  }
  if(/\.(?:html|js|css)$/.test(name)){
    const text=bytes.toString('utf8');
    assert.doesNotMatch(text,/斗仙牌|牌局小馆|斗地主|intro-dd|dd-entry|点牌选将|landlord\.js|voice-dd\.js/);
    assert(!forbidden.test(text),'Unsupported platform capability in '+name);
    if(!name.endsWith('.js')){
      for(const [,ref] of text.matchAll(/(?:src=|href=|url\()\s*['"]?([^'")\s]+)/g)){
        assert(ref.startsWith('./')&&files.includes(ref.slice(2)),name+' missing '+ref);
      }
    }
  }
  payload[name]=bytes;
}
const html=payload['index.html'].toString('utf8');
assert.match(html,/<!doctype html>/i);
assert.match(html,/viewport-fit=cover/);
assert.doesNotMatch(html,/<script(?![^>]*\bsrc=)[^>]*>|\son[a-z]+\s*=|type="module"|<iframe|<object|<base/i);
const zip=zipSync(payload,{level:9,mtime:new Date(2024,0,1)});
assert(zip.length<=10*1024*1024,'Package exceeds 10 MB');
const unpacked=unzipSync(zip);
assert.deepEqual(Object.keys(unpacked).sort(),files.slice().sort());
for(const name of files)assert(payload[name].equals(unpacked[name]),name);
fs.mkdirSync(dist,{recursive:true});
fs.mkdirSync(delivery,{recursive:true});
for(const name of files)fs.writeFileSync(path.join(dist,name),payload[name]);
fs.writeFileSync(archive,zip);
fs.copyFileSync(path.join(source,'icon.png'),path.join(delivery,'图标.png'));
fs.copyFileSync(path.join(root,'docs/cover.png'),path.join(delivery,'封面.png'));
console.log({archive,files:files.length,bytes:zip.length,sha256:createHash('sha256').update(zip).digest('hex')});
