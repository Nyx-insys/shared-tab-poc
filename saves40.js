// ZIP32 writer for the two pinned Hosts and the much smaller save archives.
// Entries have ASCII names and either precompressed or stored bytes.
const encode=text=>new TextEncoder().encode(text);
export function zip32(entries) {
  const parts=[], index=[];
  let offset=0, dirSize=0, count=0;
  for(const [name,item] of entries) {
    const filename=encode(name);
    const local=new Uint8Array(30), central=new Uint8Array(46);
    const a=new DataView(local.buffer), b=new DataView(central.buffer);
    a.setUint32(0,0x04034b50,true);
    a.setUint16(4,20,true);
    a.setUint16(8,item.method,true);
    a.setUint16(12,33,true); // 1980-01-01
    a.setUint32(14,item.crc,true);
    a.setUint32(18,item.raw.length,true);
    a.setUint32(22,item.size,true);
    a.setUint16(26,filename.length,true);
    b.setUint32(0,0x02014b50,true);
    b.setUint16(4,20,true);
    central.set(local.subarray(4),6);
    if(name.endsWith("/")) b.setUint32(38,16,true);
    b.setUint32(42,offset,true);
    parts.push(local,filename,item.raw);
    index.push(central,filename);
    offset+=local.length+filename.length+item.raw.length;
    dirSize+=central.length+filename.length;
    count++;
  }
  const end=new DataView(new ArrayBuffer(22));
  end.setUint32(0,0x06054b50,true);
  end.setUint16(8,count,true);
  end.setUint16(10,count,true);
  end.setUint32(12,dirSize,true);
  end.setUint32(16,offset,true);
  return new Blob([...parts,...index,end],{type:"application/zip"});
}

// The game's numbered slots are the entire transfer surface. Never serialize
// the Wine prefix, registry, program, memory, input permissions or history.
const slot=/^SV[0-9]{3}\.DAT$/;
const maxSlot=1024*1024, maxSave=8*1024*1024;
const invalid="Invalid or damaged VMO save. Choose an unmodified save ZIP.";
function check(ok,message=invalid) { if(!ok)throw new Error(message); }
function equal(a,b) { return a.length===b.length && a.every((x,i)=>x===b[i]); }

function stored(raw) {
  let crc=0xffffffff;
  for(const byte of raw) {
    crc^=byte;
    for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);
  }
  return {method:0,raw,size:raw.length,crc:(~crc)>>>0};
}

export function packSave({portable,corrected,slots}) {
  check(typeof portable==="boolean" && typeof corrected==="boolean" && slots.size>0);
  const header=JSON.stringify({format:"VMO-1",portable,corrected});
  const entries=[["VMO.json",stored(encode(header))]];
  let size=0;
  for(const [name,raw] of slots) {
    check(slot.test(name) && raw instanceof Uint8Array && raw.length>0 && raw.length<=maxSlot);
    size+=raw.length;
    check(size<=maxSave);
    entries.push(["SAVE/"+name,stored(raw)]);
  }
  const zip=zip32(entries);
  check(zip.size<=maxSave);
  return zip;
}

// Accept only our canonical, stored ZIP. No decompression, arbitrary paths or
// use of the trusted Host parser. Rebuilding checks CRCs, offsets, the central
// directory and the end record, including any truncation or trailing data.
export async function readSave(file) {
  check(file.size>0 && file.size<=maxSave,"Choose a VMO save ZIP of up to 8 MiB.");
  const bytes=new Uint8Array(await file.arrayBuffer());
  const view=new DataView(bytes.buffer), text=new TextDecoder();
  let at=0, info;
  const slots=new Map();
  while(at+30<=bytes.length && view.getUint32(at,true)===0x04034b50) {
    const size=view.getUint32(at+18,true), n=view.getUint16(at+26,true);
    const begin=at+30+n;
    check(n<=16 && size>0 && size<=maxSlot && begin+size<=bytes.length);
    const name=text.decode(bytes.subarray(at+30,begin));
    const raw=bytes.subarray(begin,begin+size);
    if(at===0) {
      check(name==="VMO.json" && size<=128);
      try { info=JSON.parse(text.decode(raw)); } catch { throw new Error(invalid); }
      check(info?.format==="VMO-1","Unsupported VMO save version.");
    } else {
      const id=name.slice(5);
      check(name.startsWith("SAVE/") && slot.test(id) && !slots.has(id));
      slots.set(id,raw);
    }
    at=begin+size;
  }
  check(info && slots.size);
  const save={portable:info.portable,corrected:info.corrected,slots};
  check(equal(bytes,new Uint8Array(await packSave(save).arrayBuffer())));
  return save;
}

const saveDir="/home/username/.wine/drive_c/files/SAVE";
export function collect(fs,root) {
  const dir=root+saveDir;
  const slots=new Map();
  if(!fs.analyzePath(dir).exists)return slots;
  let total=0;
  for(const name of fs.readdir(dir).sort()) {
    if(name==="." || name==="..")continue;
    check(slot.test(name),"Unrecognized file in SAVE. Export stopped.");
    const path=dir+"/"+name;
    const stat=fs.lstat(path);
    check(fs.isFile(stat.mode) && stat.size>0 && stat.size<=maxSlot &&
      !fs.streams.some(s=>s?.path===path && (s.flags&3)),"Save in progress or incomplete. Try again when the game settles.");
    total+=stat.size;
    check(total<=maxSave,"Save data is too large.");
    const data=fs.readFile(path);
    check(data.length===stat.size);
    slots.set(name,data);
  }
  return slots;
}

// Only called before the first Start in a fresh in-memory filesystem.
export function restore(fs,root,{slots}) {
  const dir=root+saveDir;
  check(!fs.analyzePath(dir).exists,"An existing SAVE folder would be overwritten. Reopen the player.");
  fs.mkdirTree(dir);
  for(const [name,data] of slots) {
    check(slot.test(name));
    fs.writeFile(dir+"/"+name,data);
    check(equal(data,fs.readFile(dir+"/"+name)),"Restored bytes did not match. Reopen the player.");
  }
}

export function saveHint(slots) {
  return slots.has("SV080.DAT") ? "Choose Yes when VMO offers battle recovery." :
    "Choose Load Data on the title screen, then select your slot.";
}

export function saveCount(slots) {
  return slots.size===1 ? "1 save file" : slots.size+" save files";
}

export const saveStyle=`
#export40{padding:4px 10px;color:#a4f1d8;white-space:nowrap}
#saveNotice{position:fixed;right:12px;top:60px;z-index:110;max-width:min(415px,calc(100vw - 54px));padding:12px 14px;border-radius:10px;border:1px solid #79d6bc;background:#132936;color:#e6f2fc;box-shadow:0 8px 30px #0007;font:14px/1.45 system-ui,sans-serif;overflow-wrap:anywhere}
#saveNotice[hidden]{display:none!important}
#saveNotice[data-error]{border-color:#ffbb96;color:#ffdec6}
#saveNotice button{float:right;margin-left:12px;padding:2px 6px;font-size:12px}
`;

// Install before the emulator and guarded player input listeners. Saving sends
// no game command. The native file is refreshed by VMO at its own checkpoints.
export function installSaves({portable,corrected,save},digest) {
  const start=document.getElementById("startbtn");
  const button=document.createElement("button");
  button.id="export40";
  button.disabled=true;
  button.textContent="Export saves";
  button.title="Download the latest VMO save files for ChatGPT Library";
  document.getElementById("stop").before(button);
  const notice=document.createElement("div");
  notice.id="saveNotice";
  notice.hidden=true;
  notice.innerHTML='<button type="button">Dismiss</button><span role="status"></span>';
  document.body.append(notice);
  notice.querySelector("button").onclick=()=>{notice.hidden=true;};
  function show(message,error=false) {
    notice.toggleAttribute("data-error",error);
    notice.querySelector("span").textContent=message;
    notice.hidden=false;
  }
  let held=null;
  for(const type of ["mousedown","mouseup","mousemove","keydown","keyup","keypress","wheel","touchstart","touchend"]){
    window.addEventListener(type,event=>{
      // Pair a press on the toolbar with its own release even after a drag.
      if(type==="mouseup") {
        if(held===event.button) { held=null; event.stopImmediatePropagation(); }
        return;
      }
      if(!event.target?.closest?.("#export40,#saveNotice"))return;
      if(type==="mousedown")held=event.button;
      event.stopImmediatePropagation();
    },true);
  }
  window.addEventListener("blur",()=>{held=null;});
  const help=document.querySelector("footer > span:last-child");
  help.textContent=save ? saveHint(save.slots) : "Export saves before closing this tab";
  start.addEventListener("click",event=>{
    try {
      // ROOT and FS are supplied by the pinned Boxedwine scripts at Start.
      if(save)restore(FS,ROOT,save);
      button.disabled=false;
    } catch(error) {
      event.stopImmediatePropagation();
      start.disabled=true;
      document.getElementById("stop").disabled=false;
      show("Could not restore saves. Reload to retry. "+error.message,true);
    }
  },{capture:true,once:true});
  button.onclick=async()=>{
    button.disabled=true;
    try {
      const slots=collect(FS,ROOT);
      check(slots.size,"No VMO save yet. Wait for a settled turn or save in the game first.");
      await new Promise(resolve=>setTimeout(resolve,350));
      const latest=collect(FS,ROOT);
      check(slots.size===latest.size && [...slots].every(([name,data])=>
        latest.has(name) && equal(data,latest.get(name))),"VMO is updating a save. Export again at a settled turn.");
      const zip=packSave({portable,corrected,slots});
      const hash=await digest(await zip.arrayBuffer());
      const stamp=new Date().toISOString().replace(/[-:.]/g,"");
      const link=document.createElement("a");
      link.download="VMO-save-"+(portable?"portable-":"stock-")+stamp+".zip";
      link.href=URL.createObjectURL(zip);
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
      show("Ask ChatGPT to store this download in Library before closing. "+
        link.download+" · "+saveCount(slots)+" · "+zip.size+" bytes · SHA-256 "+hash);
    } catch(error) { show(error.message,true); }
    finally { button.disabled=false; }
  };
}
