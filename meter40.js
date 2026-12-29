// Keep the match running while comparing scheduling and RGB scan costs.
// Sample counters are local to this tab. Measurements never synthesize input.
export const meterStyle=`
#perf38{margin:0 6px;padding:4px 6px;border-color:#486577;flex:0 0 18ch;white-space:nowrap;text-align:center;font:600 13px/1.2 ui-monospace,monospace;color:#bcdae5;cursor:pointer}
#perf38:hover,#perf38[aria-expanded=true]{color:#a6f0dc;border-color:#79d6bc;background:#183933}
#meter39{position:fixed;z-index:100;right:12px;top:56px;box-sizing:border-box;width:min(536px,calc(100vw - 24px));max-height:calc(100vh - 67px);overflow:auto;background:#142536;color:#eef5fa;border:1px solid #4e6d82;border-radius:12px;box-shadow:0 10px 34px #08111daf;padding:16px;font:14px/1.45 system-ui,sans-serif}
.human38 #meter39{top:39px}
#meter39[hidden]{display:none!important}
#meter39 .top39{background:none;padding:0;display:flex;justify-content:space-between;align-items:center;gap:8px}
#meter39 strong{font-size:16px}
#meter39 p{font-size:13px;color:#b8d1df;margin:10px 0}
#meter39 .choices{display:flex;flex-wrap:wrap;gap:7px;margin:13px 0}
#meter39 button{background:#1e3649;border:1px solid #496980;color:#e6f2fc;font:600 13px system-ui;padding:6px 9px;cursor:pointer;border-radius:6px}
#meter39 button[aria-pressed=true]{background:#153f3e;border-color:#81e7c8;color:#9fefda}
#meter39 button:disabled{cursor:default;opacity:.62}
#meter39 button:hover:enabled{border-color:#a6efd8}
#meter39 table{width:100%;border-collapse:collapse;font:13px/1.45 ui-monospace,monospace;font-variant-numeric:tabular-nums;margin:12px 0}
#meter39 td,#meter39 th{background:transparent;color:#efefef;text-align:right;border:0;border-bottom:1px solid #35526a;padding:6px 3px}
#meter39 th{font-weight:500;font-family:system-ui,sans-serif;color:#b9cedb}
#meter39 tr>:first-child{text-align:left}
#meter39 tbody tr:last-child>*{color:#a6f2d9}
#meter39 #progress39{margin-left:10px;color:#a6f2d9;font-size:13px}
/* The live row must stay still while the user presses Compare modes. */
#meter39 #audio40{font-size:13px;color:#9be5c8}
#meter39 #live39{font:13px/1.5 ui-monospace,monospace;color:#a6f2d9;min-height:3em;white-space:pre-line}
@media(max-width:560px){.human38 #turn38{font-size:12px}.human38 #perf38{display:inline-block;margin:0;flex-basis:14ch;font-size:11px}}
`;

// Install before the guest listeners. Let normal button clicks and keyboard
// activation work without delivering an extra press or a key to the emulator.
export function guardMeter(){
  const ui=event=>event.target?.closest?.("#meter39,#perf38");
  for(const type of ["mousedown","mousemove","keydown","keyup","keypress"]){
    window.addEventListener(type,e=>{if(ui(e))e.stopImmediatePropagation()},true);
  }
}

const names=["B3.9 path","SIMD only","Priority only","Both"];
const order=[0,1,3,2,2,3,1,0];
function collection(){return {ms:0,updates:0,changes:0,raw:0,scan:0,raf:0,gaps:[]}}
function combine(all,part){
  for(const key of ["ms","updates","changes","raw","scan","raf"])all[key]+=part[key];
  all.gaps.push(...part.gaps);
}
function summary(s){
  if(!s.ms) return Array(6).fill("—");
  const gaps=s.gaps.slice().sort((a,b)=>a-b);
  const rate=n=>(1000*n/s.ms).toFixed(1);
  return [rate(s.updates),rate(s.raw),rate(s.changes),rate(s.raf),
    s.raw?(s.scan/s.raw).toFixed(2):"—",
    gaps.length?String(Math.round(gaps[Math.ceil(gaps.length*0.95)-1])):"—"];
}
export function meter(config) {
  const byId=id=>document.getElementById(id);
  const button=document.createElement("button");
  button.id="perf38";
  button.setAttribute("aria-expanded","false");
  button.setAttribute("aria-controls","meter39");
  button.title="Performance · updated frames per second and time to next changed frame, before streaming";
  button.textContent="Starting…";
  byId("stop").before(button);
  const box=document.createElement("section");
  box.id="meter39";
  box.setAttribute("aria-label","Performance");
  box.hidden=true;
  box.innerHTML=`
  <div class="top39"><strong>B4.0 · Performance</strong><button id="close39">Close</button></div>
  <p id="live39">Waiting for the first frames…</p>
  <p id="audio40"></p>
  <div class="choices"><button id="blocks39">SIMD scan</button><button id="queue39">Input priority</button></div>
  <button id="compare39">Compare modes</button><span role="status" id="progress39">Ready</span>
  <table><thead><tr><th>Mode</th><th>FPS</th><th>Raw/s</th><th>RGB/s</th><th>rAF/s</th><th>Scan ms</th><th>P95 ms</th></tr></thead><tbody></tbody></table>
  <p id="explain39">All four modes run twice in mirrored order. Keep the same scene for 36 seconds. Audio stays fixed. Settings restore automatically.</p>
  <p>FPS counts browser frames with changed pixels. Raw/s counts all emulator images, RGB/s those with pixel changes. rAF/s counts browser animation callbacks. Scan shows the mean time per image. P95 shows the 95th percentile of gaps between updates. Streaming delay is excluded.</p>`;
  document.body.append(box);
  const block=byId("blocks39"),queue=byId("queue39"),compare=byId("compare39"),progress=byId("progress39");
  const rows=names.map(name=>{
    const tr=box.querySelector("tbody").insertRow();
    const th=document.createElement("th");th.scope="row";th.textContent=name;tr.append(th);
    return Array.from({length:6},()=>tr.insertCell());
  });
  const show=(i,s)=>summary(s).forEach((v,j)=>{rows[i][j].textContent=v;});
  rows.forEach((_,i)=>show(i,collection()));
  let dirty=false,active=false,press=null,delay=null,last=0,live=collection(),start=0;
  let test=null, lastSIMD=null;
  function controls(){
    block.setAttribute("aria-pressed",String(config.blocks));
    queue.setAttribute("aria-pressed",String(config.queue));
    block.disabled=!config.optimized||!config.simd||!!test;
    queue.disabled=!config.supported||!!test;
    compare.disabled=!config.optimized||!config.simd||!config.supported||!active;
    byId("audio40").textContent=(config.sound?"Game sound on":"Game sound off")+" · "+
      (config.simd===null?"Initializing":config.simd?"SIMD available":config.optimized?"Using B3.9 block scan":"Original renderer");
    if(!config.simd && config.simd!==null && config.optimized)byId("explain39").textContent="SIMD unavailable for this browser or display. The B3.9 scan is active.";
    compare.textContent=test?"Cancel test":"Compare modes";
  }
  function mode(value,t){
    config.blocks=!!(value&1);
    config.queue=!!(value&2);
    live=collection();start=t;last=0;
    controls();
  }
  function finish(reason){
    if(!test)return;
    const saved=test.saved;
    test=null;
    mode(saved,performance.now());
    progress.textContent=reason;
  }
  function segment(t){
    test.index++;
    if(test.index===order.length){finish("Complete");return}
    const i=order[test.index];
    test.begin=t+500;
    test.part=null;
    mode(i,t);
    progress.textContent=(test.index+1)+"/8 · "+names[i];
  }
  compare.onclick=()=>{
    if(test){finish("Cancelled");return}
    test={index:-1,saved:Number(config.blocks)+2*Number(config.queue),
      manual:document.body.classList.contains("human38"),totals:names.map(collection)};
    test.totals.forEach((s,i)=>show(i,s));
    segment(performance.now());
  };
  function choose(bit){
    if(test)return;
    mode((Number(config.blocks)+2*Number(config.queue))^bit,performance.now());
    progress.textContent="Settings updated";
  }
  block.onclick=()=>choose(1);
  queue.onclick=()=>choose(2);
  function toggle(){
    if(!box.hidden)finish("Cancelled");
    box.hidden=!box.hidden;
    button.setAttribute("aria-expanded",String(!box.hidden));
    if(box.hidden)byId("canvas")?.focus({preventScroll:true});
  }
  button.onclick=toggle;
  byId("close39").onclick=toggle;
  if(!config.optimized||!config.supported){
    byId("explain39").textContent=!config.optimized?
      "The original renderer counts repeated images. Enable pixel skipping before launch to compare modes.":
      "Using the B3.9 scheduler. Browser input priority is unavailable.";
  }
  controls();
  function tick(){
    const now=performance.now();
    if(test && document.body.classList.contains("human38")!==test.manual)finish("Turn changed");
    live.raf++;
    const sample=test?.part;
    if(sample)sample.raf++;
    if(dirty) {
      if(last)live.gaps.push(now-last);
      live.updates++;
      if(sample){
        if(sample.updates && last>=test.begin) sample.gaps.push(now-last);
        sample.updates++;
      }
      last=now;
      if(press!==null){delay=now-press;press=null}
      dirty=false;
    }
    if(now-start>=1000){
      live.ms=now-start;
      const fps=Math.round(live.updates*1000/live.ms);
      const next=fps+" FPS"+(delay==null?"":" · "+Math.round(delay)+" ms");
      if(button.textContent!==next)button.textContent=next;
      if(!box.hidden){
        const [,raw,rgb,raf,scan]=summary(live);
        byId("live39").textContent="Updates "+fps+"/s · rAF "+raf+"/s · Scan "+scan+" ms\nRaw "+raw+"/s · RGB "+rgb+"/s";
      }
      live=collection();start=now;
    }
    if(test && now>=test.begin){
      if(!sample){test.begin=now;test.part=collection();}
      else if(now-test.begin>=4000){
        sample.ms=now-test.begin;
        const i=order[test.index];
        combine(test.totals[i],sample);
        show(i,test.totals[i]);
        segment(now);
      }
    }
    requestAnimationFrame(tick);
  }
  window.addEventListener("mousedown",e=>{
    if(e.isTrusted && !e.defaultPrevented && ["canvas","target","commit"].includes(e.target.id)){
      press=performance.now();delay=null;
    }
  },true);
  document.addEventListener("visibilitychange",()=>{
    finish("Tab changed");
    start=performance.now();live=collection();press=delay=null;last=0;
  });
  return (ms,changed)=>{
    if(config.simd!==lastSIMD){
      lastSIMD=config.simd;
      if(!lastSIMD && test)finish("Display changed");
      if(!lastSIMD)config.blocks=false;
      controls();
    }
    if(!active){active=true;start=performance.now();controls();requestAnimationFrame(tick)}
    live.raw++;live.scan+=ms;
    if(changed)live.changes++;
    if(test?.part){test.part.raw++;test.part.scan+=ms;if(changed)test.part.changes++}
    dirty||=changed;
  };
}
