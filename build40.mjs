// Offline only. The browser imports a small amount of our own code as a module
// so that the launcher's connect-src 'none' rule can remain in force.
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
const dir=mkdtempSync(join(tmpdir(),'b40-'));
let bin;
try{
  const source=fileURLToPath(new URL('./scan40.wat',import.meta.url));
  const file=join(dir,'scan.wasm');
  execFileSync(process.argv[2]||'wat2wasm',['--enable-multi-memory',source,'-o',file]);
  bin=readFileSync(file);
} finally {rmSync(dir,{recursive:true,force:true})}
if(!WebAssembly.validate(bin))throw Error('Use Node 24 with Wasm SIMD and multiple memories');
writeFileSync(new URL('./scan40.js',import.meta.url),
  '// Generated from scan40.wat with build40.mjs. No game or emulator data.\n'+
  'export const code="'+bin.toString("base64")+'";\n');
