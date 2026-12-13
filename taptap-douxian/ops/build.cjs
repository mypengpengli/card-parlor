'use strict';
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto');
const {Script}=require('node:vm'),assert=require('node:assert/strict');
const {zipSync,unzipSync}=require('fflate');
const {version}=require('../package.json');
process.chdir(path.resolve(__dirname,'..'));
const files=fs.readdirSync('src').sort();
const out='dist/douxian';
const zip='dist/douxian-taptap-v'+version+'.zip';
fs.mkdirSync(out,{recursive:true});
const data=require('./payload.cjs').payload();
const entry=fs.readFileSync('src/index.html','utf8');
assert.match(entry,/<title>斗仙牌/);
assert.ok(fs.readFileSync('src/tap-config.js','utf8').includes("version: '"+version+"'"));
for(const file of files){
  assert.match(file,/^[a-z0-9-]+\.(webp|js|css|svg|html)$/);
  const source='src/'+file;
  assert.ok(fs.lstatSync(source).isFile());
  const b=fs.readFileSync(source);
  if(!file.endsWith('.webp')){
    const text=b.toString('utf8');
    if(file.endsWith('.js'))new Script(text,{filename:file});
    if(!file.startsWith('voice-')){
      assert.doesNotMatch(text,/landlord|斗地主|农民|地主|window\.xhs|rewardAuthor|voice-dd|intro-dd|newDD|ddHistory|\.dd-game|\.dd-entry|互动小工具|小红书|(?:client_secret|access_token)\s*[:=]/i);
      for(const [,asset] of text.matchAll(/(?:src=|href=|url\()\s*['"]([^'"]+)['"]/g)){
        if(file.endsWith('.js')&&asset==='./portrait-')continue;
        assert.ok(asset.startsWith('./'),'Non-relative asset '+asset);
        assert.ok(files.includes(asset.slice(2)),file+' lacks '+asset);
      }
    }
  }

}
for(const p of ['alan','laolu','qinghe','you'])for(const mood of ['','-proud','-surprised']){
  assert.ok(files.includes('portrait-'+p+mood+'.webp'));
}
for(const spell of ['pair','two-pairs','triple','four','straight','flush','straight-flush','fullhouse']){
  assert.ok(files.includes('spell-'+spell+'.webp'));
}
for(const name of fs.readdirSync(out))assert.ok(data['douxian/'+name],'Unexpected file in build: '+name);
for(const [name,b] of Object.entries(data))fs.writeFileSync('dist/'+name,b);
const compressed=zipSync(data,{level:9,mtime:new Date(2024,0,1)});
const actual=unzipSync(compressed);
assert.deepEqual(Object.keys(actual),Object.keys(data));
for(const [name,b] of Object.entries(data))assert.ok(b.equals(actual[name]),name);
fs.writeFileSync(zip,compressed);
const sha256=crypto.createHash('sha256').update(compressed).digest('hex');
fs.writeFileSync(zip+'.sha256',sha256+'  '+path.basename(zip)+'\n');
console.log({zip,files:Object.keys(data).length,bytes:compressed.length,sha256});
