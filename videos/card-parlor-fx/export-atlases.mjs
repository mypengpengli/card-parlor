import {execFileSync} from 'node:child_process';
import {readdirSync,statSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';

const frames=resolve('renders/frames');
const count=readdirSync(frames).filter(n=>/^frame_\d{6}\.png$/.test(n)).length;
if(count!==108)throw new Error(`Expected 108 HyperFrames frames, got ${count}`);
const out=resolve('../../card-parlor');
const proof=resolve('renders/proof');mkdirSync(proof,{recursive:true});
const ff=(args)=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{maxBuffer:96*1024*1024});
const specs=[{name:'collision',start:1,frames:36,rows:5},{name:'ascension',start:37,frames:72,rows:9}];
const report={renderer:'HyperFrames 0.8.35',sourceFrames:count,fps:24,sourceDuration:4.5,atlasCell:{width:480,height:270,columns:8},assets:[],proofs:[]};
for(const spec of specs){
  const file=resolve(out,`fx-${spec.name}.webp`);
  ff(['-framerate','24','-start_number',String(spec.start),'-i',resolve(frames,'frame_%06d.png'),'-vf',`trim=end_frame=${spec.frames},scale=480:270:flags=lanczos,format=rgba,tile=8x${spec.rows}:nb_frames=${spec.frames}:color=black@0`,'-frames:v','1','-c:v','libwebp','-quality','82','-compression_level','6',file]);
  const rgba=ff(['-i',file,'-f','rawvideo','-pix_fmt','rgba','-']);
  const width=3840,height=270*spec.rows;
  if(rgba.length!==width*height*4)throw new Error('Unexpected dimensions');
  let zero=0,partial=0,opaque=0,paddingNonzero=0;
  for(let i=3;i<rgba.length;i+=4){const a=rgba[i];if(a===0)zero++;else if(a===255)opaque++;else partial++;const p=(i-3)/4;const cell=Math.floor(Math.floor(p/width)/270)*8+Math.floor(p%width/480);if(cell>=spec.frames&&a!==0)paddingNonzero++;}
  if(!zero||!partial||paddingNonzero)throw new Error(`Bad alpha: ${JSON.stringify({zero,partial,paddingNonzero})}`);
  report.assets.push({...spec,file,width,height,bytes:statSync(file).size,alpha:{zero,partial,opaque,paddingNonzero}});
}
for(const [label,number] of [['frame-zero',1],['collision-impact',15],['ascension-peak',60]]){
  const src=resolve(frames,`frame_${String(number).padStart(6,'0')}.png`),dst=resolve(proof,label+'.png');
  ff(['-i',src,'-frames:v','1',dst]);
  const rgba=ff(['-i',dst,'-f','rawvideo','-pix_fmt','rgba','-']);let nonzero=0;for(let i=3;i<rgba.length;i+=4)if(rgba[i])nonzero++;
  report.proofs.push({label,file:dst,sourceFrame:number,seconds:(number-1)/24,nonzeroAlphaPixels:nonzero});
}
writeFileSync(resolve('renders/atlas-verification.json'),JSON.stringify(report,null,2)+'\n');
console.log(JSON.stringify(report,null,2));
