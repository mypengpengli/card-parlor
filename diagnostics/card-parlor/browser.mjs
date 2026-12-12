import {writeFile} from 'node:fs/promises';
const pages=await fetch('http://127.0.0.1:9373/json/list').then(r=>r.json());
const page=pages.find(p=>p.type==='page');if(!page)throw Error('No browser page');
const ws=new WebSocket(page.webSocketDebuggerUrl),pending=new Map();let seq=0;export const errors=[];
ws.onmessage=e=>{const d=JSON.parse(e.data);if(d.id&&pending.has(d.id)){const p=pending.get(d.id);pending.delete(d.id);clearTimeout(p.t);d.error?p.reject(Error(d.error.message)):p.resolve(d.result);}if(d.method==='Runtime.exceptionThrown')errors.push(d.params.exceptionDetails.exception?.description||d.params.exceptionDetails.text);};
await new Promise((resolve,reject)=>{ws.onopen=resolve;ws.onerror=reject;});
export function send(method,params={}){return new Promise((resolve,reject)=>{const id=++seq,t=setTimeout(()=>{pending.delete(id);reject(Error('Timeout '+method));},25000);pending.set(id,{resolve,reject,t});ws.send(JSON.stringify({id,method,params}));});}
export async function ev(expression){const r=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
export const wait=ms=>new Promise(r=>setTimeout(r,ms));
export async function click(action){await ev(`(()=>{const el=document.querySelector('[data-action="${action}"]');if(!el||el.disabled)throw Error('Unavailable action ${action}');el.click();})()`);await wait(100);}
export async function size(width,height=844,scale=1){await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:scale,mobile:true});}
export async function shot(name){const r=await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false});await writeFile(name,Buffer.from(r.data,'base64'));}
export async function reload(){await send('Page.reload');await wait(300);}
// Fixtures run against a local mock of the container storage bridge, so
// reloads restore the same native record. Dedicated migration tests use no patch().
const mockStorage=`
  window.xhs=window.xhs||{launchOptions:{miniToolEnv:{buildVersion:9533000}}};
  const storageMock=window.xhs.miniTool||(window.xhs.miniTool={});
  if(!storageMock.getStorage)storageMock.getStorage=async({key})=>({data:localStorage.getItem(key)});
  if(!storageMock.setStorage)storageMock.setStorage=async({key,data})=>{localStorage.setItem(key,data);return {errMsg:'setStorage:ok'}};
`;
let mocked=false;
export async function patch(data){
  if(!mocked){await send('Page.addScriptToEvaluateOnNewDocument',{source:mockStorage});mocked=true;}
  const script=await send('Page.addScriptToEvaluateOnNewDocument',{source:`localStorage.setItem('card-parlor-save-v1',${JSON.stringify(JSON.stringify(data))});`});await reload();await send('Page.removeScriptToEvaluateOnNewDocument',{identifier:script.identifier});}
export async function state(){return ev(`JSON.parse(localStorage.getItem('card-parlor-save-v1'))`);}
export async function until(fn,timeout=30000){const start=Date.now();while(Date.now()-start<timeout){if(await fn())return;await wait(120);}throw Error('Condition timeout');}
export function close(){ws.close();}
await send('Runtime.enable');await send('Page.enable');
