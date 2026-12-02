import {readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
let count=0;
for(const folder of ['', 'tests/', 'scripts/'])for(const name of await readdir(new URL('../'+folder,import.meta.url))){
    if(!/\.(?:js|mjs)$/.test(name))continue;
    const result=spawnSync(process.execPath,['--check',folder+name],{cwd:root,encoding:'utf8'});
    if(result.status!==0)throw new Error(result.stderr||'Syntax check failed');count++;
}
console.log(`Syntax checks passed: ${count} JavaScript files.`);
