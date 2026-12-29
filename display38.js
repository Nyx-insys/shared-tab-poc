// Run only inside the verified ST-JIT build. Keep the original presenter as
// a fallback for different display types. All runtime changes are in memory.
export function hookRuntime(bytes) {
  const src=new TextDecoder().decode(bytes);
  const start='function boxedwinePresentSoftwareFrame(pixels,width,height){';
  if(src.indexOf(start)<0 || src.indexOf(start)!==src.lastIndexOf(start)) throw Error("Unrecognized software renderer.");
  return src.replace(start, start+'if(Module.relayDraw && Module.relayDraw(HEAPU32,pixels>>>2,width,height))return;');
}

// Each software frame is XRGB in the emulator. Ignore only the unused high
// byte. Compare every pixel, so even a one-pixel cursor change is preserved.
export function difference(input,offset,w,h,last,output,first) {
  let top=h,bottom=-1,left=w,right=-1;
  let n=0;
  for(let y=0;y<h;y++) {
    let l=w, r=-1;
    for(let x=0;x<w;x++,n++) {
      const c=input[offset+n]&0xffffff;
      if(!first && c===last[n]) continue;
      last[n]=c;
      output[n]=0xff000000|(c&0xff00)|((c&255)<<16)|(c>>>16);
      if(l===w) l=x;
      r=x;
    }
    if(r<0) continue;
    if(y<top)top=y;
    bottom=y;
    if(l<left)left=l;
    if(r>right)right=r;
  }
  return bottom<0 ? null : [left,top,right-left+1,bottom-top+1];
}

export function installDisplay(mod,board,optimized) {
  const label=document.createElement("span");
  label.id="perf38";
  label.title="Changed game frames per second · time from the last in-game press to the next changed frame in the browser. Excludes streaming delay.";
  label.textContent="Starting…";
  document.getElementById("stop").before(label);
  let active=false, dirty=false, frames=0, t0=0, press=null, delay=null;
  function frame() {
    const t=performance.now();
    if(dirty) {
      frames++;
      if(press!==null) {delay=t-press;press=null;}
      dirty=false;
    }
    if(t-t0>=1000) {
      const rate=Math.round(frames*1000/(t-t0));
      const next=rate+" FPS"+(delay==null?"":" · "+Math.round(delay)+" ms");
      if(next!==label.textContent) label.textContent=next;
      frames=0;t0=t;
    }
    requestAnimationFrame(frame);
  }
  function changed() {
    if(!active) {active=true;t0=performance.now();requestAnimationFrame(frame);}
    dirty=true;
  }
  window.addEventListener("mousedown",e=>{
    if(e.isTrusted && !e.defaultPrevented && ["canvas","target","commit"].includes(e.target.id)){
      press=performance.now();delay=null;
    }
  },true);
  document.addEventListener("visibilitychange",()=>{frames=0;t0=performance.now();press=delay=null;});
  const original=mod.boxedwinePresentSoftwareFrame;
  mod.boxedwinePresentSoftwareFrame=function(...args) {
    const result=original.apply(this,args);
    if(!active) label.title="Game canvas updates per second · press to next update. Excludes streaming delay.";
    changed();
    return result;
  };
  if(!optimized || new Uint8Array(Uint32Array.of(1).buffer)[0]!==1) return;
  let ctx,image,last,output,full=true;
  function invalidate(){full=true;}
  board.addEventListener("contextrestored",invalidate);
  mod.relayDraw=(heap,offset,w,h)=>{
    if(!w||!h||w*h>4096*4096||offset+w*h>heap.length) {full=true;return false;}
    if(!ctx) ctx=board.getContext("2d",{alpha:false,willReadFrequently:true});
    if(!ctx) return false;
    if(!image || image.width!==w || image.height!==h || board.width!==w || board.height!==h) {
      board.width=w;board.height=h;
      board.parentElement.style.setProperty("--boxedwine-canvas-width",w);
      board.parentElement.style.setProperty("--boxedwine-canvas-height",h);
      image=ctx.createImageData(w,h);
      last=new Uint32Array(w*h);
      output=new Uint32Array(image.data.buffer);
      full=true;
    }
    const area=difference(heap,offset,w,h,last,output,full);
    if(area) {
      ctx.putImageData(image,0,0,...area);
      full=false;
      changed();
    }
    return true;
  };
}
