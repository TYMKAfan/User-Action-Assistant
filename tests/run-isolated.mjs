import {cp,mkdir,readFile,writeFile,mkdtemp,rm,rmdir,lstat,readdir,realpath} from 'node:fs/promises';
import {spawn,execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import net from 'node:net';
import {randomUUID} from 'node:crypto';
import {createHash} from 'node:crypto';
import {startMockApi} from './mock-api.mjs';

const project=path.resolve(fileURLToPath(new URL('../',import.meta.url)));
const source=process.env.ST_SOURCE;
if(!source)throw new Error('Set ST_SOURCE to a trusted SillyTavern source directory (read-only)');
const sourceRoot=await realpath(source);
if(sourceRoot===project)throw new Error('ST_SOURCE must identify SillyTavern, not the extension');
const local=path.join(project,'.local');await mkdir(local,{recursive:true});
const runRoot=await mkdtemp(path.join(local,'isolated-'));
const runtime=path.join(runRoot,'sillytavern'),dataRoot=path.join(runtime,'uaa-test-data'),scratch=path.join(runRoot,'tmp');
await mkdir(runtime);await mkdir(scratch);
const nonce=randomUUID();let child,mock;
const oldEnv=Object.fromEntries(['TEMP','TMP','TMPDIR'].map(key=>[key,process.env[key]]));
for(const key of Object.keys(oldEnv))process.env[key]=scratch;
const env={...process.env,NODE_COMPILE_CACHE:path.join(runRoot,'node-cache'),HF_HOME:path.join(runRoot,'hf-cache'),GIT_CEILING_DIRECTORIES:runRoot};
let log='';
const safePath=p=>{const relative=path.relative(local,path.resolve(p));if(!relative||relative.startsWith('..')||path.isAbsolute(relative))throw new Error('Unsafe isolated path');return p;};
async function assertNoLinks(dir){for(const entry of await readdir(dir,{withFileTypes:true})){const full=path.join(dir,entry.name);const stat=await lstat(full);if(stat.isSymbolicLink())throw new Error('Unexpected link in isolated runtime');if(stat.isDirectory())await assertNoLinks(full);}}
async function runNode(script,extraEnv){
    await new Promise((resolve,reject)=>{
        const p=spawn(process.execPath,[path.join(project,script)],{cwd:project,env:{...env,...extraEnv},stdio:'inherit'});
        p.once('error',reject);p.once('exit',code=>code===0?resolve():reject(new Error(`${script} failed (${code})`)));
    });
}
try{
    const manifest=JSON.parse(await readFile(path.join(sourceRoot,'package.json'),'utf8'));
    if(manifest.name!=='sillytavern'||manifest.version!=='1.19.1')throw new Error('This fixture targets verified SillyTavern 1.19.1');
    console.log('Preparing isolated tracked source and independent dependency copy…');
    const files=execFileSync('git',['-C',sourceRoot,'ls-files','-z'],{encoding:'utf8',maxBuffer:8*1024*1024}).split('\0').filter(Boolean);
    for(const file of files){const target=path.resolve(runtime,file);if(!target.startsWith(runtime+path.sep))throw new Error('Invalid source path');await mkdir(path.dirname(target),{recursive:true});await cp(path.join(sourceRoot,file),target,{dereference:true});}
    // Dereference into a real copy, never a junction to the everyday instance.
    if(process.platform==='win32'){
        try {execFileSync('robocopy.exe',[path.join(sourceRoot,'node_modules'),path.join(runtime,'node_modules'),'/E','/XJ','/R:1','/W:1','/NFL','/NDL','/NJH','/NJS','/NP'],{stdio:'pipe'});}
        catch(error){if(typeof error.status!=='number'||error.status>=8)throw new Error('Independent dependency copy failed');}
    }else await cp(path.join(sourceRoot,'node_modules'),path.join(runtime,'node_modules'),{recursive:true,dereference:true});
    const require=(await import('node:module')).createRequire(path.join(runtime,'package.json'));
    const YAML=require('yaml');const config=YAML.parse(await readFile(path.join(runtime,'default/config.yaml'),'utf8'));
    config.enableDownloadableTokenizers=false;config.enableServerPlugins=false;config.enableServerPluginsAutoUpdate=false;
    config.extensions??={};config.extensions.autoUpdate=false;config.browserLaunch??={};config.browserLaunch.enabled=false;
    config.listen=false;config.enableUserAccounts=false;
    await writeFile(path.join(runtime,'config.yaml'),YAML.stringify(config));
    const fixtureSettings=JSON.parse(await readFile(path.join(runtime,'default/content/settings.json'),'utf8'));
    fixtureSettings.firstRun=false;await mkdir(path.join(dataRoot,'default-user'),{recursive:true});
    await writeFile(path.join(dataRoot,'default-user/settings.json'),JSON.stringify(fixtureSettings));
    const extension=path.join(dataRoot,'default-user/extensions/User-Action-Assistant');
    if(!process.env.ST_EXTENSION_GIT_URL){
        await mkdir(extension,{recursive:true});
        for(const file of ['manifest.json','index.js','core.js','connection.js','style.css'])await cp(path.join(project,file),path.join(extension,file));
    }
    await writeFile(path.join(runtime,'public/uaa-test-isolation.json'),JSON.stringify({nonce}));
    const port=await new Promise((resolve,reject)=>{const probe=net.createServer();probe.once('error',reject);probe.listen(0,'127.0.0.1',()=>{const port=probe.address().port;probe.close(()=>resolve(port));});});
    const base=`http://127.0.0.1:${port}`;
    mock=await startMockApi(nonce);
    child=spawn(process.execPath,['server.js','--dataRoot',dataRoot,'--port',String(port),'--listen','false','--autorun','false'],{cwd:runtime,env,stdio:['ignore','pipe','pipe']});
    child.stdout.on('data',chunk=>{log+=chunk.toString();});child.stderr.on('data',chunk=>{log+=chunk.toString();});
    const deadline=Date.now()+90000;let ready=false;
    while(Date.now()<deadline){if(child.exitCode!==null)throw new Error('Isolated server exited before startup');try{const response=await fetch(base+'/uaa-test-isolation.json',{signal:AbortSignal.timeout(1000)});if(response.ok&&(await response.json()).nonce===nonce){ready=true;break;}}catch{}await new Promise(resolve=>setTimeout(resolve,300));}
    if(!ready)throw new Error('Isolated server startup timed out');
    console.log('Owned isolated server ready; running baseline and independent-API integration…');
    const testEnv={ST_TEST_URL:base,ST_TEST_NONCE:nonce,ST_MOCK_URL:mock.url};
    if(process.env.ST_EXTENSION_GIT_URL){
        await runNode('tests/cloud-install.mjs',testEnv);
        const branch=execFileSync('git',['-C',extension,'branch','--show-current'],{encoding:'utf8'}).trim();
        if(branch!=='release')throw new Error('Cloud installation did not select the release branch');
        const installedFiles=execFileSync('git',['-C',extension,'ls-tree','-r','--name-only','HEAD'],{encoding:'utf8'}).trim().split('\n').sort();
        const expected=['README.md','connection.js','core.js','index.js','manifest.json','style.css'].sort();
        if(JSON.stringify(installedFiles)!==JSON.stringify(expected))throw new Error('Cloud installation contains unexpected development files');
        await mkdir(path.join(project,'test-results/release'),{recursive:true});
        await writeFile(path.join(project,'test-results/release/installed-tree.json'),JSON.stringify({branch,commit:execFileSync('git',['-C',extension,'rev-parse','HEAD'],{encoding:'utf8'}).trim(),files:installedFiles},null,2));
    }
    await runNode('tests/integration.mjs',testEnv);
    await runNode('tests/independent.integration.mjs',testEnv);
    for(const file of ['manifest.json','index.js','core.js','connection.js','style.css']){
        const hash=buffer=>createHash('sha256').update(buffer).digest('hex');
        if(hash(await readFile(path.join(project,file)))!==hash(await readFile(path.join(extension,file))))throw new Error('Runtime asset changed during verification: '+file);
    }
    console.log('Both integration suites passed.');
}catch(error){
    await mkdir(path.join(project,'test-results'),{recursive:true});
    // The instance contains only synthetic data. Never log a real user's settings.
    await writeFile(path.join(project,'test-results/isolated-server-failure.log'),log);
    throw error;
}finally{
    if(child&&child.exitCode===null){child.kill();await new Promise(resolve=>{if(child.exitCode!==null)resolve();else child.once('exit',resolve);});}
    await mock?.close();
    await assertNoLinks(safePath(runRoot));await rm(safePath(runRoot),{recursive:true,force:true});
    try{await rmdir(local);}catch{}
    for(const [key,value] of Object.entries(oldEnv)){if(value===undefined)delete process.env[key];else process.env[key]=value;}
    console.log('Owned test processes stopped; generated runtime and temporary files removed.');
}
