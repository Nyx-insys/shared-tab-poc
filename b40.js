import {zip32,readSave,installSaves,saveStyle,saveHint,saveCount} from "./saves40.js";
import {patchRuntime,installEngine} from "./engine40.js";
import {guardMeter,meter,meterStyle} from "./meter40.js";
import {adaptBattle,adaptControl,turnStyle} from "./turns39.js?rev=3";
// B4.0 — page-local adapter for the verified original and B3.5b Host archives.
// Nothing selected is posted to a server, sent to a worker or written to a cache.
const HOST = "7e4fd7d913c99c3c4095a08fbeabc1383804e6ebba8803eb29daf76f2719d36f";
const SIZE = 137896417;
const PATCH_SIZE=137912754, PATCH_HOST="c91f575025e6ce69790f069610f762cf4fa8a8c4f468fc66a20ce3dbe71a0cc2";
const ROOT = "vantage-master-browser-B3.5/";
const WEB = "Boxedwine-26R2-Web-build28/www/";
const WINE = "TinyCore15Wine11.0-web.zip";
const utf8 = new TextDecoder();
const encode = text => new TextEncoder().encode(text);
const get = id => document.getElementById(id);
const choose = get("host"), mode = get("seat"), load = get("load");
const assert = (value, message) => { if (!value) throw new Error(message); };
const digest = async bytes => Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),
  b => b.toString(16).padStart(2,"0")).join("");

function status(message, error = false) {
  get("check").classList.toggle("error", error);
  get("check").textContent = message;
}

async function bootstrap() {
  assert(window === top && isSecureContext && navigator.serviceWorker, "Use a top-level HTTPS tab with service workers.");
  if (!crossOriginIsolated) {
    if (location.search === "?isolate") throw new Error("Isolation unavailable. Reopen a fresh tab with service workers enabled.");
    const reg = await navigator.serviceWorker.register("./b40-sw.js",{scope:"./b40.html"});
    const worker = reg.installing || reg.waiting || reg.active;
    assert(worker, "Could not install the isolation worker.");
    if (worker.state !== "activated") await new Promise((resolve,reject) => {
      const timer = setTimeout(() => reject(new Error("Worker activation timed out.")),15000);
      worker.addEventListener("statechange",() => {
        if (worker.state === "activated") { clearTimeout(timer); resolve(); }
        if (worker.state === "redundant") { clearTimeout(timer); reject(new Error("Worker unavailable.")); }
      });
    });
    location.replace("./b40.html?isolate");
    return;
  }
  history.replaceState(null,"",location.pathname);
  assert(typeof SharedArrayBuffer === "function" && typeof WebAssembly === "object", "Shared memory or Wasm unavailable.");
  new DecompressionStream("deflate-raw");
  get("env").textContent="Secure · Isolated · Shared memory available";
  status("Expected file: vantage-master-browser-B3.5-Host.zip");
  choose.disabled=false;
}

// Read only the two already fingerprinted ZIP32 archives, never arbitrary input.
// Both use methods 0/8, ASCII paths and no comment.
function indexZip(bytes,prefix) {
  const view = new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const u16 = i => view.getUint16(i,true), u32 = i => view.getUint32(i,true);
  const end = bytes.length-22;
  assert(u32(end)===0x06054b50,"Missing ZIP directory.");
  let p = u32(end+16);
  const files = new Map();
  for(let n=u16(end+10);n>0;n--) {
    const at=u32(p+42), len=u16(p+28);
    assert(u32(p)===0x02014b50 && u32(at)===0x04034b50,"Invalid ZIP entry.");
    const path=utf8.decode(bytes.subarray(p+46,p+46+len));
    if(path.startsWith(prefix)) {
      const start=at+30+u16(at+26)+u16(at+28);
      const raw=bytes.subarray(start,start+u32(p+20));
      const method=u16(p+10), size=u32(p+24);
      assert((method===0 || method===8) && raw.length===u32(p+20),"Unsupported ZIP entry.");
      files.set(path.slice(prefix.length),{method,size,raw,crc:u32(p+16)});
    }
    p+=46+len+u16(p+30)+u16(p+32);
  }
  async function read(path) {
    const item=files.get(path);
    assert(item,"Missing component: "+path);
    if(item.method===0) return item.raw;
    const stream=new Blob([item.raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
    const out=new Uint8Array(await new Response(stream).arrayBuffer());
    assert(out.length===item.size,"Incomplete data: "+path);
    return out;
  }
  return {files,read,text:async path=>utf8.decode(await read(path))};
}

async function corrections(host,portable) {
  // B3.5b generates these changes in Python. The private browser data file
  // contains only the edits and expected checksums for this exact archive.
  const source=JSON.parse(await host.text("browser/b38-english.json"));
  const fixed=new Map();
  for (const [name,recipe] of [["vmv2.exe",source.program],["DATA10.DAT",portable?source.portable:source.stock]]) {
    const path=portable && name==="DATA10.DAT"?"local/portable/":"local/b0b/VMO_WIN/";
    const data=(await host.read(path+name)).slice();
    for (const [offset,part] of recipe.edits) {
      const change=Uint8Array.from(atob(part),v=>v.charCodeAt(0));
      assert(Number.isSafeInteger(offset) && offset>=0 && offset+change.length<=data.length,"Invalid correction.");
      data.set(change,offset);
    }
    assert(await digest(data)===recipe.sha256,"English correction check failed.");
    fixed.set(name,{method:0,size:data.length,raw:data,crc:recipe.crc32});
  }
  return fixed;
}
// Reuse compressed payloads except for verified in-memory edits. Keep SAVE/ empty.
function gameZip(host,portable,fixed) {
  const prefix="local/b0b/VMO_WIN/";
  const entries=new Map();
  for(const [path,entry] of host.files) {
    if(!path.startsWith(prefix)) continue;
    const name=path.slice(prefix.length);
    const item=fixed.get(name) ?? (portable && ["DATA10.DAT","DATA10.DIR"].includes(name)
      ? host.files.get("local/portable/"+name) : entry);
    entries.set(name,item);
  }
  assert(entries.size===39,"Expected 38 files and an empty SAVE folder.");
  return zip32(entries);
}

// Same layout values as the offline launcher's validated English build.
// Check the serialization against its layout fingerprint before enabling controls.
async function layout() {
  const fields={blue:455168,dx:-1,dy:1,first:110096,hp:48,inactive:1,link:104,mask:128,
    origin:101384,other_hp:453376,other_stride:36,pointer:101124,red:455192,section:4579328,
    section_rva:385024,side:4,size:694392,slot:9,slots:8,stride:108,xy:2};
  const json=JSON.stringify(fields).replaceAll(",",", ").replaceAll(":",": ");
  assert(await digest(encode(json))==="2841d5241674560bb4dc417f4339d66fe2cc50a95a6d89884780aa7856833078",
    "Layout check failed.");
  return json;
}

// An uninitialized MP counter can briefly exceed 120 while the battle
// is created. No action has been offered yet. Keep the opening deadline,
// reset the agreement count and require the original full opening checks.
function prepareControls(source) {
  const code=adaptControl(source);
  const anchor='if (deadline && state.control==="resolving"';
  assert(code.split(anchor).length===2,"Unsupported transition check.");
  return code.replace(anchor,`if (deadline && now<=deadline && state.control==="observing" &&
          state.deliveries===0 && state.snapshot.revision===0 && !state.snapshot.actor &&
          error.message==="invalid_mp") {
        game.observe({});
        return;
      }
      `+anchor);
}

async function prepare(host,seat,corrected,fast,sound) {
  const agent=seat==="blue" || seat==="red";
  const portable=seat==="portable";
  assert(agent || portable || seat==="trace" || seat==="manual","Unknown mode.");
  const fixed=corrected ? await corrections(host,portable) : new Map();
  const web=indexZip(await host.read("local/b0b/Boxedwine-26R2-Web.zip"),WEB);
  const runtime=name=>web.read("st-jit/"+name);
  const source=name=>host.text("browser/"+name);
  const scripts=async names=>(await Promise.all(names.map(source))).join("\n");
  let extra="", style=await source("launch.css");
  if(agent || seat==="trace") {
    extra+=";(() => {\nconst layout = "+await layout()+";\n";
    if(agent) extra+="const agentSeat = "+JSON.stringify(seat)+";\n";
    extra+="const correctedEnglish = "+JSON.stringify(corrected)+";\n";
    extra+=await scripts(["guest.js","trace.js"])+"\n";
    if(agent) {
      style+=await source("play.css")+turnStyle.replace(":not(#stop)",":not(#stop):not(#export40)");
      extra+=await host.text("panel/render.js")+"\n";
      extra+=await scripts(["english.js","request.js"])+"\n";
      extra+=adaptBattle(await source("battle.js"))+"\n"+await source("surface.js")+"\n";
      extra+=prepareControls(await source("control.js"));
    } else extra+=await source("observe.js");
    extra+="\n})();\n";
  }
  if(!agent) {
    const titles=portable?["Declaration of War","Clashing Waves","Challenge the Void","Twin Stars at Sea"]:[];
    extra+=";(() => {\nconst portableTitles = "+JSON.stringify(titles)+";\n"+await source("versus.js")+"\n})();";
  }
  const empty=new Uint8Array(22);
  empty.set([80,75,5,6]);
  const archives=new Map([
    ["game.zip",gameZip(host,portable,fixed)],
    ["game-jit-modules.zip",new Blob([empty])],
    [WINE,new Blob([await web.read("data/"+WINE)])]
  ]);
  const html=await source("launch.html");
  const body=html.slice(html.indexOf("<body>")+6,html.indexOf("<script"));
  const main=await runtime("boxedwine.js");
  let boot=await source("launch.js");
  assert(boot.split("sound=true").length===2,"Unknown sound setting.");
  if(!sound)boot=boot.replace("sound=true","sound=false");
  // Once the player is running, only poll the audio status once a second.
  // The game and its sound callback continue to run at their original rates.
  boot=boot.replace("let peakSamples = 0;", "let peakSamples = 0, lastPoll = -Infinity;")
    .replace('byId("timer").textContent = titleTime ?', `if(titleTime && performance.now()-lastPoll<1000)return;
    if(titleTime)lastPoll=performance.now();
    byId("timer").textContent = titleTime ?`);
  if(!sound)boot=boot.replace('"AudioWorklet inactive"','"Game sound off"');
  return {body,archives,fast,corrected,sound,portable,styles:[await runtime("boxedwine.css"),style+meterStyle+saveStyle],
    scripts:[await runtime("fsfs.js"),await runtime("boxedwine-shell.js"),await source("opening.js"),
      boot+"\n"+extra],wasm:await runtime("boxedwine.wasm"),main:patchRuntime(main,fast)};
}

function include(type,bytes) {
  return new Promise((resolve,reject)=>{
    const css=type==="text/css";
    const el=document.createElement(css?"link":"script");
    const url=URL.createObjectURL(new Blob([bytes],{type}));
    el.onload=()=>{URL.revokeObjectURL(url);resolve();};
    el.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("Player component failed to load."));};
    if(css) {el.rel="stylesheet";el.href=url;} else el.src=url;
    document.head.append(el);
  });
}

async function launch(player) {
  // Only the pinned archive is parsed. No executable content from other files.
  get("splash").remove();
  document.body.innerHTML=player.body;
  document.title="B4.0 · Vantage Master V2";
  get("status").textContent="Preparing runtime…";
  const files=player.archives;
  // Boxedwine requests three local ZIP names. Never fall through to the network.
  // The Wasm bytecode is supplied directly before Emscripten starts.
  window.fetch=async (url,opts={})=>{
    if ((opts.method || "GET")!=="GET" || !files.has(url)) throw new Error("Unexpected player request.");
    const data=files.get(url);
    files.delete(url);
    return new Response(data,{headers:{"Content-Type":"application/zip"}});
  };
  for(const css of player.styles) await include("text/css",css);
  guardMeter();
  installSaves(player,digest);
  for(const script of player.scripts) await include("text/javascript",script);
  window.Module.wasmBinary=player.wasm;
  if(player.corrected) document.querySelector("header h1").textContent+=" · EN";
  get("environment").textContent+=" · B4.0 · Host verified"+(player.corrected?" · English corrected":"");
  installEngine(window.Module,get("boxedwine-webgl-canvas-0"),player.fast,meter,player.sound);
  await include("text/javascript",player.main);
}

const fix=get("fix"), fast=get("fast"), sound=get("sound");
const restore=get("restore"), clear=get("clearRestore"), note=get("restoreStatus");
let verified,save,previous;
function resetSave() {
  save=undefined;
  if(previous) {
    mode.value=previous.mode;
    fix.checked=previous.corrected;
    previous=undefined;
  }
  mode.disabled=load.disabled=restore.disabled=!verified;
  fix.disabled=!verified?.files.has("browser/b38-english.json");
  clear.hidden=true;
  note.className="";
  note.textContent="Use a VMO save ZIP from Export saves.";
}
function clearSave() {
  restore.value="";
  resetSave();
}
clear.onclick=clearSave;
restore.onchange=async()=>{
  resetSave();
  const file=restore.files[0];
  if(!verified || !file)return;
  previous={mode:mode.value,corrected:fix.checked};
  choose.disabled=restore.disabled=fix.disabled=mode.disabled=load.disabled=true;
  note.textContent="Checking save data…";
  try {
    const data=await readSave(file);
    assert(!data.corrected || verified.files.has("browser/b38-english.json"),
      "This save needs the B3.5b Host with English corrections.");
    // The guarded controller verifies a new Navy Lake opening. A restored
    // battle cannot inherit that proof or an approval from another session.
    mode.value=data.portable?"portable":"manual";
    fix.checked=data.corrected;
    save=data;
    note.className="ready";
    note.textContent="Verified · "+saveCount(data.slots)+" · Manual play. "+saveHint(data.slots);
    load.disabled=false;
  }catch(error){
    note.className="error";
    note.textContent=error.message;
  }finally{
    choose.disabled=restore.disabled=false;
    clear.hidden=false;
  }
};
const parts = new Map();
choose.onchange=async()=>{
  verified=undefined;
  clearSave();
  fix.checked=false;
  fix.disabled=mode.disabled=load.disabled=true;
  if(!choose.files.length) return status("Select the original Host ZIP.");
  choose.disabled=true;
  try {
    let files=Array.from(choose.files);
    if (files.every(f=>/^host-[0-9]{3}\.part$/.test(f.name))) {
      for (const f of files) parts.set(f.name,f);
      files=[...parts.values()].sort((a,b)=>a.name.localeCompare(b.name));
      const total=files.reduce((sum,f)=>sum+f.size,0);
      if (total<SIZE) {
        choose.value="";
        status("Parts loaded: "+files.length+" · "+total+" bytes. Choose the remaining parts.");
        return;
      }
    } else {
      assert(files.length===1,"Select one Host ZIP or a set of host-000.part files.");
    }
    parts.clear();
    const size=files.reduce((sum,f)=>sum+f.size,0);
    const patched=size===PATCH_SIZE;
    assert(patched||size===SIZE,"Choose the full Host ZIP. The small update ZIP cannot run by itself.");
    status("Checking the archive in memory…");
    const bytes=new Uint8Array(await new Blob(files).arrayBuffer());
    assert(await digest(bytes)===(patched?PATCH_HOST:HOST),"Archive mismatch. Select the verified Host ZIP.");
    verified=indexZip(bytes,ROOT);
    fix.checked=patched;
    status("Host verified · 38 game files · "+(patched?"B3.5b English available":"B3.5 original text"));
    resetSave();
  }catch(err){parts.clear();choose.value="";status(err.message,true);}
  finally {choose.disabled=false;}
};
load.onclick=async()=>{
  if(!verified || load.disabled) return;
  choose.disabled=mode.disabled=load.disabled=fast.disabled=sound.disabled=fix.disabled=restore.disabled=clear.disabled=true;
  status("Preparing the player in this tab…");
  try {
    assert(!save || (mode.value===(save.portable?"portable":"manual") && fix.checked===save.corrected),
      "Save edition mismatch. Reselect the save file.");
    const player=await prepare(verified,mode.value,fix.checked,fast.checked,sound.checked);
    player.save=save;
    verified=undefined;
    choose.value="";
    await launch(player);
  }catch(err){
    if(get("check")) {
      status(err.message,true);
      choose.disabled=load.disabled=fast.disabled=sound.disabled=restore.disabled=clear.disabled=false;
      mode.disabled=!!save;
      fix.disabled=!!save || !verified?.files.has("browser/b38-english.json");
    } else {
      get("status").textContent=err.message+" Reload to retry.";
      get("stop").disabled=false;
      get("stop").onclick=()=>location.reload();
    }
  }
};
bootstrap().catch(err=>{get("env").textContent="Setup incomplete";status(err.message,true);});
