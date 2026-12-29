// node check39.mjs in a checkout of the static site. No Host required.
import assert from "node:assert/strict";
import {blocks,patchRuntime,createQueue,installEngine} from "./engine39.js";
import {difference} from "./display38.js";
let seed=18271, count=0;
const random=()=>seed=(Math.imul(seed,1664525)+1013904223)>>>0;
for(const [w,h] of [[1,1],[7,9],[8,1],[16,31],[113,97],[64,64],[1024,768]]){
  const n=w*h,offset=11,input=new Uint32Array(n+19);
  const a=new Uint32Array(n),b=new Uint32Array(n),out=new Uint32Array(n),ref=new Uint32Array(n);
  for(let test=0;test<40;test++){
    const first=test===0 || test===18;
    if(test===0 || test===24) for(let i=0;i<n;i++) input[offset+i]=random();
    else if(test===2) for(let i=0;i<n;i++) input[offset+i]^=0xff000000;
    else if(test>=3 && test<=10) input[offset+n-1-((test-3)%n)]^=1<<(test-3);
    else if(test>10 && test%4) for(let i=0;i<test*8;i++) input[offset+random()%n]=random();
    const rect=blocks(input,offset,w,h,a,out,first);
    const expected=difference(input,offset,w,h,b,ref,first);
    assert.deepEqual(rect,expected);
    assert.deepEqual(a,b);
    assert.deepEqual(out,ref);
    if(test===1 || test===2) assert.equal(rect,null);
    if(first) assert.deepEqual(rect,[0,0,w,h]);
    count++;
  }
}
const enc=s=>new TextEncoder().encode(s);
const draw='function boxedwinePresentSoftwareFrame(pixels,width,height){}';
const tick='MainLoop.setImmediate(MainLoop.runner)';
const sample=enc(draw+tick);
for(const bad of ['',draw,tick,draw+draw+tick,draw+tick+';'+tick]){
  assert.throws(()=>patchRuntime(enc(bad)));
}
assert.match(patchRuntime(sample),/Module\.relayDraw/);
assert.match(patchRuntime(sample),/Module\.relayQueue/);
assert.doesNotMatch(patchRuntime(sample,false),/Module\.relayDraw/);
console.log('Compared '+count+' frames including color, alpha, edge pixels and odd widths. Runtime hook checks passed.');

let listener,channel;
class PortPair {
  constructor(){
    channel=this;
    this.port1={};
    this.port2={postMessage:()=>{this.messages++}};
    this.messages=0;
  }
  advance(){assert.ok(this.messages>0);this.messages--;this.port1.onmessage()}
}
const page={hidden:false,addEventListener:(event,cb)=>{assert.equal(event,'visibilitychange');listener=cb}};
const config={queue:true};
const enqueue=createQueue(config,page,PortPair);
let steps=0;
const original=fn=>{throw Error('Unexpected fallback')};
const step=()=>{if(++steps<3)enqueue(step,original)};
enqueue(step,original);
assert.equal(steps,0);
channel.advance();
assert.equal(steps,1);
page.hidden=true;
listener();
channel.advance();
assert.equal(steps,1);
assert.equal(channel.messages,0);
page.hidden=false;
listener();
listener();
assert.equal(channel.messages,1);
channel.advance();
channel.advance();
assert.equal(steps,3);
assert.equal(channel.messages,0);
page.hidden=true;
enqueue(step,original);
assert.equal(channel.messages,0);
page.hidden=false;
listener();
channel.advance();
assert.equal(steps,4);
config.queue=false;
const tasks=[];
enqueue(step,fn=>tasks.push(fn));
createQueue({queue:true},page,null)(step,fn=>tasks.push(fn));
assert.deepEqual(tasks,[step,step]);

// Verify the same image cache across mode changes and context restoration.
let reset,settings;
const rects=[],counts=[];
const canvas={addEventListener:(_,cb)=>{reset=cb},parentElement:{style:{setProperty(){}}},
  getContext:()=>({createImageData:(w,h)=>({width:w,height:h,data:new Uint8ClampedArray(w*h*4)}),
    putImageData:(_img,x,y,...r)=>rects.push(r)})};
const mock={};
globalThis.document=page;
const NativeChannel=globalThis.MessageChannel;
globalThis.MessageChannel=PortPair;
installEngine(mock,canvas,true,c=>{settings=c;return (cost,changed)=>counts.push(changed)});
globalThis.MessageChannel=NativeChannel;
delete globalThis.document;
const image=new Uint32Array(16);
const paint=()=>mock.relayDraw(image,0,8,2);
paint();paint();settings.blocks=false;paint();
image[7]=0x100;
paint();settings.blocks=true;paint();
image[8]=0x01000001;
paint();reset();paint();
mock.relayDraw(image,0,4,4);
assert.deepEqual(counts,[true,false,false,true,false,true,true,true]);
assert.deepEqual(rects,[[0,0,8,2],[7,0,1,1],[0,1,1,1],[0,0,8,2],[0,0,4,4]]);
console.log("Queue handoff, fallback, restoration and resize passed.");

// Dropping the mouse highlight may change the option list while the
// original press is still in transit. No unit or balance may change.
const {rangePending}=await import("./turns39.js");
for(const stage of ["move","placement"]){
  const before={stage,actor:0,units:[{pos:[50,48]}],mp:[120,120],options:[{target:[44,48]}]};
  const hovered={...before,options:[]};
  assert.equal(rangePending(before,hovered),true);
  for(const delta of [{actor:1},{mp:[104,120]},{units:[{pos:[44,48]}]},{stage:"command"}]){
    assert.equal(rangePending(before,{...hovered,...delta}),false);
  }
}
assert.equal(rangePending({stage:"turn"},{stage:"turn"}),false);
console.log("Checked pending hover changes and conflicting board evidence.");
