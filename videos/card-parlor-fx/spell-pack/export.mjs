import {execFileSync} from 'node:child_process';
import {readdirSync,statSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
const names=['pair','two-pairs','triple','straight','flush','fullhouse','four','straight-flush'];
const dir=resolve('renders/frames'),out=resolve('../../../card-parlor');
if(readdirSync(dir).filter(f=>/^frame_\d{6}\.png$/.test(f)).length!==144)throw Error('Expected144 actual HyperFrames frames');
const ff=args=>execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y',...args],{maxBuffer:32*1024*1024});
const report=[];
for(const [i,name] of names.entries()){
 const file=resolve(out,'spell-'+name+'.webp');ff(['-framerate','24','-start_number',String(i*18+1),'-i',resolve(dir,'frame_%06d.png'),'-vf','trim=end_frame=18,scale=320:180:flags=lanczos,format=rgba,tile=6x3:nb_frames=18:color=black@0','-frames:v','1','-c:v','libwebp','-quality','85','-compression_level','6',file]);
 const data=ff(['-i',file,'-f','rawvideo','-pix_fmt','rgba','-']);let zero=0,soft=0;for(let p=3;p<data.length;p+=4){if(data[p]===0)zero++;else if(data[p]<255)soft++;}if(!zero||!soft)throw Error('Missing transparent/soft pixels');
 report.push({name,bytes:statSync(file).size,frames:18,cell:[320,180],grid:[6,3],alpha:{zero,soft}});
}
ff(['-framerate','24','-start_number','127','-i',resolve(dir,'frame_%06d.png'),'-filter_complex','[0:v]trim=end_frame=18,scale=320:180:flags=lanczos,split[a][b];[a]palettegen=reserve_transparent=1[p];[b][p]paletteuse=alpha_threshold=64','-loop','0',resolve('renders/dragon-comparison.gif')]);
writeFileSync(resolve('renders/asset-report.json'),JSON.stringify({renderer:'HyperFrames0.9.45',totalBytes:report.reduce((n,x)=>n+x.bytes,0),assets:report,gifBytes:statSync('renders/dragon-comparison.gif').size},null,2));
console.log(JSON.stringify({assets:report.map(x=>({name:x.name,bytes:x.bytes})),totalBytes:report.reduce((n,x)=>n+x.bytes,0),gifBytes:statSync('renders/dragon-comparison.gif').size}));
