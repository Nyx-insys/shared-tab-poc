// XRGB input and little-endian ImageData. The comparison ignores only the
// unused byte. Even a single changed pixel must reach the battle observer.
import {difference as scalar} from "./display38.js";

export function blocks(heap,offset,w,h,last,out,first) {
  if(first || (w&7)) return scalar(heap,offset,w,h,last,out,first);
  const src=heap.subarray(offset,offset+w*h);
  let top=h,bottom=-1,left=w,right=-1;
  for(let y=0,i=0;y<h;y++){
    const row=i,end=row+w;
    let lo=end,hi=-1;
    for(;i<end;i+=8){
      const a=(src[i]^last[i]) | (src[i+1]^last[i+1]) |
              (src[i+2]^last[i+2]) | (src[i+3]^last[i+3]);
      const b=(src[i+4]^last[i+4]) | (src[i+5]^last[i+5]) |
              (src[i+6]^last[i+6]) | (src[i+7]^last[i+7]);
      if(!((a|b)&0xffffff)) continue;
      for(let k=i;k<i+8;k++){
        const c=src[k]&0xffffff;
        if(c===last[k]) continue;
        last[k]=c;
        out[k]=0xff000000|(c&0xff00)|((c&255)<<16)|(c>>>16);
        if(lo===end) lo=k;
        hi=k;
      }
    }
    if(hi<0) continue;
    if(y<top) top=y;
    bottom=y;
    if(lo-row<left) left=lo-row;
    if(hi-row>right) right=hi-row;
  }
  return bottom<0?null:[left,top,right-left+1,bottom-top+1];
}

// Only replace the verified ST-JIT software presentation and immediate
// scheduling call sites. Emscripten still owns the runner and loop lifetime.
export function patchRuntime(bytes,fast=true) {
  let src=new TextDecoder().decode(bytes);
  const edit=(from,to)=>{
    const start=src.indexOf(from);
    if(start<0 || start!==src.lastIndexOf(from)) throw Error("Unsupported ST-JIT runtime.");
    src=src.slice(0,start)+to+src.slice(start+from.length);
  };
  const draw='function boxedwinePresentSoftwareFrame(pixels,width,height){';
  if(fast)edit(draw,draw+'if(Module.relayDraw && Module.relayDraw(HEAPU32,pixels>>>2,width,height))return;');
  edit('MainLoop.setImmediate(MainLoop.runner)', 'Module.relayQueue(MainLoop.runner,MainLoop.setImmediate)');
  return src;
}

// A private, asynchronous task for each Boxedwine step. Never run two steps
// recursively. Keep the original callback if the runtime replaces its runner.
// In a background tab, hold the next step and resume it once on visibility.
export function createQueue(config,doc=document,Channel=globalThis.MessageChannel) {
  let channel=null,waiting=null,posted=false;
  try { if(Channel) channel=new Channel(); } catch { /* original queue below */ }
  config.supported=!!channel;
  if(!channel)config.queue=false;
  function post(){
    if(!waiting || posted || doc.hidden)return;
    posted=true;
    channel.port2.postMessage(0);
  }
  if(channel){
    channel.port1.onmessage=()=>{
      posted=false;
      if(doc.hidden || !waiting)return;
      const fn=waiting;
      waiting=null;
      fn();
    };
    doc.addEventListener("visibilitychange",post);
  }
  return (fn,original)=>{
    if(!config.queue || !channel || waiting)return original(fn);
    waiting=fn;
    post();
  };
}

export function installEngine(mod,board,optimized,meter) {
  const fast=optimized && new Uint8Array(Uint32Array.of(1).buffer)[0]===1;
  const config={optimized:fast,blocks:fast,queue:true};
  mod.relayQueue=createQueue(config);
  const record=meter(config);
  const original=mod.boxedwinePresentSoftwareFrame;
  mod.boxedwinePresentSoftwareFrame=function(...args){
    const value=original.apply(this,args);
    record(0,true);
    return value;
  };
  if(!fast)return;
  let ctx,image,last,out,full=true;
  board.addEventListener("contextrestored",()=>{full=true});
  mod.relayDraw=(heap,offset,w,h)=>{
    if(!w || !h || w*h>4096*4096 || offset+w*h>heap.length){full=true;return false}
    ctx??=board.getContext("2d",{alpha:false,willReadFrequently:true});
    if(!ctx)return false;
    if(!image || image.width!==w || image.height!==h || board.width!==w || board.height!==h){
      board.width=w;board.height=h;
      board.parentElement.style.setProperty("--boxedwine-canvas-width",w);
      board.parentElement.style.setProperty("--boxedwine-canvas-height",h);
      image=ctx.createImageData(w,h);
      last=new Uint32Array(w*h);
      out=new Uint32Array(image.data.buffer);
      full=true;
    }
    const start=performance.now();
    const rect=(config.blocks?blocks:scalar)(heap,offset,w,h,last,out,full);
    const cost=performance.now()-start;
    if(rect){
      ctx.putImageData(image,0,0,...rect);
      full=false;
    }
    record(cost,!!rect);
    return true;
  };
}
