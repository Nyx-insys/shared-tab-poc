// Offline B4.0 checks. No Host ZIP or external dependencies.
import assert from 'node:assert/strict';
import {difference} from './display38.js';
import {blocks} from './engine39.js';
import {scanner,writePCM,makeScheduler} from './engine40.js';

let seed=40, frames=0;
const random=()=>seed=(Math.imul(1664525,seed)+1013904223)>>>0;
const memory=new WebAssembly.Memory({initial:51,maximum:56});
assert.equal(scanner(null,16,1),null);
assert.equal(scanner(memory,31,4),null);
assert.equal(scanner(memory,0,3),null);
for(const [w,h,offset] of [[16,1,33],[16,24,9],[48,37,29],[128,244,7],[1024,768,13]]){
  const a=scanner(memory,w,h);
  assert.ok(a,'Tests require Node 24 with multiple Wasm memories and SIMD.');
  const n=w*h, output=new Uint32Array(a.pixels.buffer,a.pixels.byteOffset,n);
  const reference=new Uint32Array(n),rgb=new Uint32Array(n);
  for(let i=0;i<64;i++){
    if(i===41)memory.grow(1);
    const heap=new Uint32Array(memory.buffer);
    if(i===0||i===60)for(let j=0;j<n;j++)heap[offset+j]=random();
    if(i===2)for(let j=0;j<n;j++)heap[offset+j]^=0xff000000;
    if(i>=3&&i<=18)heap[offset+i-3]^=1;
    if(i>=19&&i<=34)heap[offset+n-1-(i-19)]^=0x800000;
    if(i>=35&&i<60)for(let j=0;j<i*5;j++)heap[offset+random()%n]^=random();
    const first=i===0||i===62;
    const expected=difference(heap,offset,w,h,reference,rgb,first);
    const before=heap.slice();
    const rect=first||i===44||i===55?blocks(heap,offset,w,h,a.last,output,first):a.rect(offset);
    assert.deepEqual(rect,expected);
    assert.deepEqual(a.last,reference);
    assert.deepEqual(output,rgb);
    assert.deepEqual(heap,before);
    if(i===1||i===2||i===61||i===63)assert.equal(rect,null);
    frames++;
  }
}
console.log(frames+' frames match the scalar reference, including bounds, alpha, edge pixels, memory growth and mode switches.');

for(const channels of [1,2,6,8]){
  const n=32*channels;
  const src=Float32Array.from({length:n+12},(_,i)=>Math.sin(.17*i));
  for(const pos of [0,1,15,31])for(const frames of [1,2,17,31,32]){
    const pcm=new Float32Array(new SharedArrayBuffer(n*4)), expected=new Float32Array(n);
    writePCM(src,5,pcm,pos*channels,frames*channels);
    for(let i=0;i<frames*channels;i++)expected[(pos*channels+i)%n]=src[5+i];
    assert.deepEqual(pcm,expected);
  }
}
console.log('80 contiguous and wrapped PCM copies matched.');

const handlers={},jobs=[],posts=[],priorities=[];
const page={hidden:false,addEventListener(k,f){handlers[k]=f}};
class Channel {
  constructor(){this.port1={};this.port2={postMessage:()=>jobs.push(()=>this.port1.onmessage())}}
}
class Controller {
  constructor(){this.signal={}}
  setPriority(p){priorities.push(p)}
}
const api={MessageChannel:Channel,TaskController:Controller,
  scheduler:{postTask(fn){posts.push(fn);return Promise.resolve()}}};
const cfg={queue:true};
const {enqueue}=makeScheduler(cfg,page,api);
let steps=0;
function advance(){steps++}
const old=()=>assert.fail('Unexpected original scheduler call');
enqueue(advance,old);
handlers.pointermove({isTrusted:false});assert.equal(priorities.length,0);
handlers.pointerdown({isTrusted:true});handlers.pointermove({isTrusted:true});
assert.deepEqual(priorities,['user-blocking']);assert.equal(steps,0);
const first=posts.shift();first();first();
assert.equal(steps,1);assert.deepEqual(priorities,['user-blocking','user-visible']);
enqueue(advance,old);
page.hidden=true;
posts.shift()();
assert.equal(steps,1);assert.equal(jobs.length,0);
page.hidden=false;handlers.visibilitychange();handlers.visibilitychange();jobs.shift()();
assert.equal(steps,2);assert.equal(jobs.length,0);
cfg.queue=false;enqueue(advance,old);jobs.shift()();assert.equal(steps,3);
cfg.queue=true;api.scheduler.postTask=()=>Promise.reject(Error('queue unavailable'));
enqueue(advance,old);await Promise.resolve();jobs.shift()();assert.equal(steps,4);assert.equal(cfg.queue,false);
const disabled={queue:true};
makeScheduler(disabled,page,{MessageChannel:null}).enqueue(advance,f=>f());
assert.equal(steps,5);assert.equal(disabled.supported,false);
console.log('Priority, visibility, fallback and single delivery checks passed.');

// Exercise the entire presenter across a settings change and a reset.
const {installEngine}=await import('./engine40.js');
const savedChannel=globalThis.MessageChannel;
globalThis.document=page;
globalThis.MessageChannel=Channel;
globalThis.ImageData=class {constructor(data,width,height){Object.assign(this,{data,width,height})}};
try {
  let cfg,reset;
  const results=[],rects=[],mod={};
  const canvas={addEventListener:(_,fn)=>{reset=fn},parentElement:{style:{setProperty(){}}},
    getContext:()=>({
      createImageData:(w,h)=>new ImageData(new Uint8ClampedArray(w*h*4),w,h),
      putImageData:(_im,x,y,...rect)=>rects.push(rect)
    })};
  installEngine(mod,canvas,true,c=>{cfg=c;return (t,changed)=>results.push(changed)},true);
  const mem=new WebAssembly.Memory({initial:1}),w=32,h=4;
  const pixels=new Uint32Array(mem.buffer);
  const paint=()=>mod.relayDraw(pixels,1,w,h,mem);
  paint();assert.equal(cfg.simd,true);paint();
  pixels[16]=0xff000000;paint();cfg.blocks=false;
  pixels[128]=0x10203;paint();cfg.blocks=true;paint();
  pixels[16]=0xff121314;paint();reset();paint();
  mod.relayDraw(pixels,1,31,4,mem);assert.equal(cfg.simd,false);
  assert.deepEqual(results,[true,false,false,true,false,true,true,true]);
  assert.deepEqual(rects,[[0,0,32,4],[31,3,1,1],[15,0,1,1],[0,0,32,4],[0,0,31,4]]);
  assert.equal(mod.relayDraw(pixels,pixels.length-1,w,h,mem),false);
} finally {
  globalThis.MessageChannel=savedChannel;
  delete globalThis.document;delete globalThis.ImageData;
}
console.log('Full presenter, restoration, switching and fallback widths passed.');
