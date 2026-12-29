// Offline checks. Only synthetic save data belongs here.
import assert from 'node:assert/strict';
import {packSave,readSave,collect,restore,saveHint} from './saves40.js';

const auto="SV080.DAT", first="SV100.DAT";
const slots=new Map([[auto,new Uint8Array([0,1,2,255])],
                     [first,Uint8Array.from({length:3692},(_,i)=>i%256)]]);
const save={portable:false,corrected:true,slots};
for(const portable of [true,false])for(const corrected of [true,false]){
  const expected={portable,corrected,slots};
  const actual=await readSave(packSave(expected));
  assert.deepEqual(actual,expected);
  assert.match(saveHint(actual.slots),/recovery/);
}
assert.match(saveHint(new Map([[first,slots.get(first)]])),/Load Data/);
assert.throws(()=>packSave({...save,slots:new Map()}));
for(const name of ["../SV080.DAT","SV080.DAT.exe","SV08.DAT","sv080.dat","SV080.DAT\n","SV０８０.DAT"]) {
  assert.throws(()=>packSave({...save,slots:new Map([[name,slots.get(auto)]])}));
}

const raw=new Uint8Array(await packSave(save).arrayBuffer());
const reject=bytes=>assert.rejects(readSave(new Blob([bytes])),/save/i);
for(const n of [0,20,50,96,raw.length-1])await reject(raw.slice(0,n));
for(const i of [0,8,14,18,26,30,43,106,197,raw.length-48,raw.length-1]) {
  const bad=raw.slice();
  bad[i]^=0x80;
  await reject(bad);
}
await reject(new Uint8Array([...raw,0]));
await reject(new Uint8Array(8*1024*1024+1));
const ascii=new TextDecoder("latin1").decode(raw);
for(const name of [auto,"../X0.DAT","SV100.TXT"]) {
  const bad=raw.slice();
  bad.set(new TextEncoder().encode(name),ascii.indexOf(first));
  await reject(bad);
}

const root="/session", dir=root+"/home/username/.wine/drive_c/files/SAVE";
const files=new Map();
let exists=false;
const fs={
  streams:[],
  analyzePath(path){assert.equal(path,dir);return {exists}},
  mkdirTree(path){assert.equal(path,dir);exists=true},
  writeFile(path,data){assert.ok(path.startsWith(dir+"/"));files.set(path,data.slice())},
  readFile(path){return files.get(path).slice()},
  lstat(path){return {mode:1,size:files.get(path).length}},
  isFile:mode=>mode===1,
  readdir(path){
    assert.equal(path,dir);
    return [".","..",...[...files.keys()].map(s=>s.slice(dir.length+1))];
  }
};
assert.equal(collect(fs,root).size,0);
restore(fs,root,await readSave(packSave(save)));
assert.deepEqual(collect(fs,root),slots);
assert.throws(()=>restore(fs,root,save),/overwritten/);
fs.streams.push({path:dir+"/"+auto,flags:2});
assert.throws(()=>collect(fs,root),/progress/);
fs.streams=[];
files.delete(dir+"/"+auto);
assert.deepEqual([...collect(fs,root).keys()],[first]);
files.set(dir+"/unexpected.exe",new Uint8Array([0]));
assert.throws(()=>collect(fs,root),/Unrecognized/);
files.delete(dir+"/unexpected.exe");
files.set(dir+"/"+first,new Uint8Array());
assert.throws(()=>collect(fs,root),/incomplete/);
console.log("Save ZIP round trips, validation, fresh-session restore and live slot checks passed.");
