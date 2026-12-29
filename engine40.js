// The B3.9 block scan and private queue remain usable on older browsers.
import {blocks,createQueue,patchRuntime as previous} from './engine39.js';
import {code} from './scan40.js';

function edit(source,key,replacement) {
  const n=source.indexOf(key);
  if(n<0 || n!==source.lastIndexOf(key))throw Error('Unsupported Boxedwine hook.');
  return source.slice(0,n)+replacement+source.slice(n+key.length);
}

// An aligned ring buffer write needs at most two bulk copies. Publication
// of the write index and all drain/underrun accounting stay in Boxedwine.
export function writePCM(src,start,pcm,dst,count) {
  const n=Math.min(count,pcm.length-dst);
  pcm.set(src.subarray(start,start+n),dst);
  if(n<count)pcm.set(src.subarray(start+n,start+count),0);
}

export function patchRuntime(bytes,fast=true) {
  let s=previous(bytes,fast);
  if(fast)s=edit(s,'Module.relayDraw(HEAPU32,pixels>>>2,width,height)',
    'Module.relayDraw(HEAPU32,pixels>>>2,width,height,wasmMemory)');
  const timer='audio.timer=setInterval(function(){audio.tick()},10)';
  const register='audio.devices.set(id,device);';
  const remove='BoxedwineAudio.devices.delete(device.id)';
  s=edit(s,timer,'');
  s=edit(s,register,register+'if(audio.timer===null)'+timer+';');
  s=edit(s,remove,remove+';if(!BoxedwineAudio.devices.size){clearInterval(BoxedwineAudio.timer);BoxedwineAudio.timer=null}');
  const loop='for(let i=0;i<frames;++i){const destination=(write+i&device.capacity-1)*device.channels;';
  return edit(s,loop,'if(!unaligned&&frames>0&&source+frames*device.channels<=HEAPF32.length)'+
    'Module.relayPCM(HEAPF32,source,device.pcm,(write&device.capacity-1)*device.channels,frames*device.channels);else '+loop);
}

let compiled;
export function scanner(memory,width,height) {
  if(!memory || !(memory instanceof WebAssembly.Memory) || (width&15) ||
     width<=0 || height<=0 || width*height>4096*4096)return null;
  try {
    if(compiled===undefined)compiled=new WebAssembly.Module(Uint8Array.from(atob(code),c=>c.charCodeAt(0)));
    const {scan,cache}=new WebAssembly.Instance(compiled,{env:{heap:memory}}).exports;
    const count=width*height;
    cache.grow(Math.ceil(count*8/65536)-1);
    return {
      memory, last:new Uint32Array(cache.buffer,0,count),
      pixels:new Uint8ClampedArray(cache.buffer,count*4,count*4),
      rect(offset) {
        const [l,t,r,b]=scan(offset*4,width,height);
        return b?[l,t,r-l,b-t]:null;
      }
    };
  } catch {
    if(compiled===undefined)compiled=null;
    return null;
  }
}

export function installEngine(mod,board,optimized,meter,withSound) {
  const fast=optimized && new Uint8Array(Uint32Array.of(1).buffer)[0]===1;
  const config={optimized:fast,blocks:fast,queue:true,sound:withSound,simd:null};
  mod.relayPCM=writePCM;
  const scheduler=makeScheduler(config);
  mod.relayQueue=scheduler.enqueue;
  const record=meter(config);
  const original=mod.boxedwinePresentSoftwareFrame;
  mod.boxedwinePresentSoftwareFrame=function(...args){
    const result=original.apply(this,args);
    record(0,true);
    return result;
  };
  if(!fast)return;
  let ctx,image,last,out,full=true,simd;
  board.addEventListener('contextrestored',()=>{full=true});
  mod.relayDraw=(heap,offset,w,h,memory)=>{
    if(!Number.isSafeInteger(offset)||offset<0||w<=0||h<=0||w*h>4096*4096||offset+w*h>heap.length){
      full=true;return false;
    }
    ctx??=board.getContext('2d',{alpha:false,willReadFrequently:true});
    if(!ctx)return false;
    if(!image || image.width!==w || image.height!==h || board.width!==w || board.height!==h ||
       (simd && (simd.memory!==memory || memory.buffer!==heap.buffer))) {
      board.width=w;board.height=h;
      board.parentElement.style.setProperty('--boxedwine-canvas-width',w);
      board.parentElement.style.setProperty('--boxedwine-canvas-height',h);
      simd=memory?.buffer===heap.buffer && !heap.byteOffset?scanner(memory,w,h):null;
      if(simd) {
        try {image=new ImageData(simd.pixels,w,h)} catch {simd=null}
      }
      if(!simd)image=ctx.createImageData(w,h);
      last=simd?.last??new Uint32Array(w*h);
      out=new Uint32Array(image.data.buffer,image.data.byteOffset,w*h);
      config.simd=!!simd;
      full=true;
    }
    // The first frame seeds both cache planes. Switching paths shares that
    // same cache, so changing a setting does not manufacture a new frame.
    const start=performance.now();
    const rect=simd && config.blocks && !full ? simd.rect(offset) : blocks(heap,offset,w,h,last,out,full);
    const ms=performance.now()-start;
    if(rect){
      ctx.putImageData(image,0,0,...rect);
      full=false;
    }
    record(ms,!!rect);
    return true;
  };
}

// Prioritize only the next emulator step for an actual input. An idle
// display keeps the browser's normal user-visible priority. Every step
// still yields to the browser and honors the original Emscripten runner.
export function makeScheduler(config,doc=document,api=globalThis) {
  const fallbackState={queue:true};
  const fallback=createQueue(fallbackState,doc,api.MessageChannel);
  const tasks=api.scheduler;
  let controller,waiting=null,boost=false;
  if(tasks?.postTask && api.TaskController) {
    try{controller=new api.TaskController({priority:'user-visible'})}catch{}
  }
  config.supported=!!controller && fallbackState.supported;
  if(!config.supported)config.queue=false;
  function promote(e) {
    if(!config.queue || boost || !e.isTrusted || doc.hidden ||
       e.target?.closest?.('#meter39,#perf38'))return;
    boost=true;
    controller.setPriority('user-blocking');
  }
  if(config.supported){
    for(const name of ['pointermove','pointerdown','pointerup','keydown','keyup','wheel']){
      doc.addEventListener(name,promote,{capture:true,passive:true});
    }
  }
  function enqueue(fn,original) {
    if(!config.queue || !controller || doc.hidden || waiting)return fallback(fn,original);
    const token=waiting={};
    const deliver=()=>{
      if(waiting!==token)return;
      waiting=null;
      if(boost){boost=false;controller.setPriority('user-visible')}
      if(doc.hidden)return fallback(fn,original);
      fn();
    };
    const fail=err=>{
      if(waiting!==token)throw err; // A thrown runner must never be replayed.
      waiting=null;
      config.queue=config.supported=false;
      fallback(fn,original);
    };
    try {tasks.postTask(deliver,{signal:controller.signal}).catch(fail)}
    catch(err){fail(err)}
  }
  return {enqueue};
}
