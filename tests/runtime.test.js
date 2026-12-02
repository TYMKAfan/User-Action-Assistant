import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import * as core from '../core.js';
import * as connection from '../connection.js';

// Execute the real entry point with a small DOM/event/clock adapter. This tests
// extension behavior, not the host UI or network (covered by the isolated run).
const source=readFileSync(new URL('../index.js',import.meta.url),'utf8').replace(/^import .*;\r?\n/gm,'');
const KEY='user_action_assistant_v1';
function fixture(saved={}) {
    const ids=new Map(), timers=new Map(), handlers=new Map(), documentListeners=new Map();
    let next=0, now=10000, hostBusy=false, saves=0, confirms=0;
    class Node {
        constructor(tag){this.tagName=tag;this.children=[];this.listeners=new Map();this.value='';this.style={display:'none'};this.classList={add(){}};}
        set id(id){this._id=id;ids.set(id,this);} get id(){return this._id;}
        setAttribute(k,v){if(k==='id')this.id=v;else this[k]=v;}
        append(...nodes){for(const n of nodes){this.children.push(n);n.parentNode=this;}}
        insertBefore(n,b){this.children.splice(this.children.indexOf(b),0,n);n.parentNode=this;}
        replaceChildren(...n){this.children=[];this.append(...n);}
        addEventListener(type,fn){const a=this.listeners.get(type)||[];a.push(fn);this.listeners.set(type,a);}
        dispatchEvent(e){e.target??=this;for(const f of this.listeners.get(e.type)||[])f(e);return !e.defaultPrevented;}
        focus(){} setSelectionRange(){}
    }
    const body=new Node('body');
    for(const id of ['send_form','send_textarea','extensions_settings2','mes_stop']){const n=new Node('div');n.id=id;body.append(n);}
    const c={chatId:'A',characterId:0,chat:[{mes:'虚构的测试剧情'}],extensionSettings:{[KEY]:saved},extensionPrompts:{},
        eventTypes:new Proxy({},{get:(_,k)=>k}),eventSource:{on:(k,f)=>handlers.set(k,f)},saveSettingsDebounced:()=>saves++,
        generateRaw:async()=> '[{"label":"观察","text":"先观察环境。"}]',generateQuietPrompt:async()=> '["询问当前情况。"]'};
    const document={body,readyState:'complete',getElementById:id=>ids.get(id),createElement:t=>new Node(t),addEventListener:(k,f)=>documentListeners.set(k,f)};
    const sandbox={...core,...connection,AbortController,document,SillyTavern:{getContext:()=>c},isGenerating:()=>hostBusy,
        Date:class extends Date {static now(){return now;}},getComputedStyle:n=>n.style,
        Event:class {constructor(type,opts){this.type=type;Object.assign(this,opts);}},
        window:{confirm:()=>{confirms++;return false;}},console:{error:()=>assert.fail('不得记录原始错误')},
        setTimeout:f=>{timers.set(++next,f);return next;},clearTimeout:id=>timers.delete(id),
        setInterval:()=>assert.fail('应当直接初始化'),clearInterval(){}};
    vm.runInNewContext(source,sandbox,{filename:'index.js'});
    const flush=async()=>{for(let i=0;i<20;i++)await Promise.resolve();};
    const emit=async(k,...args)=>{handlers.get(k)?.(...args);await flush();};
    const click=async(id)=>{ids.get(id).dispatchEvent({type:'click'});await flush();};
    const change=async(key,value)=>{const s=c.extensionSettings[KEY];
        const input=ids.get('uaa-settings').children.flatMap(n=>n.children).find(n=>n['data-uaa-setting']===key);
        assert.ok(input,`missing setting ${key}`);if(typeof s[key]==='boolean')input.checked=value;else input.value=value;
        input.dispatchEvent({type:input.tagName==='textarea'?'input':'change'});await flush();};
    return {c,ids,timers,documentListeners,click,change,emit,flush,settings:()=>c.extensionSettings[KEY],
        status:()=>ids.get('uaa-status').textContent,options:()=>ids.get('uaa-dynamic').children,
        tick:async(ms=850)=>{now+=ms;const batch=[...timers.values()];timers.clear();batch.forEach(f=>f());await flush();},
        setHostBusy:v=>hostBusy=v,saves:()=>saves,confirms:()=>confirms};
}
const deferred=()=>{let resolve,reject;const promise=new Promise((a,b)=>{resolve=a;reject=b;});return {promise,resolve,reject};};

test('入口迁移异常设置并保留有效旧配置',()=>{
    for(const value of [null,'broken',[]]){const f=fixture(value);assert.equal(f.settings().auto,false);assert.equal(f.settings().count,5);}
    const f=fixture({preference:'虚构偏好',count:'7',mode:'invalid'});assert.equal(f.settings().preference,'虚构偏好');assert.equal(f.settings().count,7);assert.equal(f.settings().mode,'raw');
    const legacy=fixture({apiKey:'synthetic-legacy-key'});assert.equal(legacy.settings().apiKey,undefined);
});
test('宿主替换设置对象后，字段编辑写入当前对象',async()=>{const f=fixture();f.c.extensionSettings[KEY]={...core.DEFAULTS,fill:'replace'};await f.change('fill','append');assert.equal(f.settings().fill,'append');});
test('固定选项只填入草稿，覆盖取消和确认均不发送',async()=>{
    const f=fixture({fixed:'测试|固定内容'});let calls=0,inputs=0;f.c.generateRaw=async()=>{calls++;};
    const textarea=f.ids.get('send_textarea');textarea.addEventListener('input',()=>inputs++);textarea.value='草稿';
    f.ids.get('uaa-fixed').children[0].dispatchEvent({type:'click'});assert.equal(textarea.value,'草稿\n固定内容');assert.equal(calls,0);assert.equal(inputs,1);
    await f.change('fill','replace');f.ids.get('uaa-fixed').children[0].dispatchEvent({type:'click'});assert.equal(textarea.value,'草稿\n固定内容');assert.equal(f.confirms(),1);
    textarea.value='';f.ids.get('uaa-fixed').children[0].dispatchEvent({type:'click'});assert.equal(textarea.value,'固定内容');assert.match(f.status(),/尚未发送/);assert.equal(f.saves(),1);
});
test('手动生成每批一次，不拦截正文输入，独立模式不改共享输出长度',async()=>{
    const f=fixture(),d=deferred();let calls=0;f.c.generateRaw=args=>{calls++;assert.equal(args.responseLength,undefined);assert.equal(args.trimNames,false);return d.promise;};
    await f.click('uaa-generate');await f.click('uaa-generate');assert.equal(calls,1);assert.equal(f.documentListeners.has('click'),false);assert.equal(f.documentListeners.has('keydown'),false);
    d.resolve('[{"label":"选项","text":"虚构行动。"}]');await f.flush();assert.equal(f.options().length,1);
});
test('上下文模式参数与空聊天保护',async()=>{
    const f=fixture({mode:'quiet',responseLength:600});f.c.generateQuietPrompt=async args=>{assert.equal(args.responseLength,600);assert.match(args.quietPrompt,/本次输出要求/);return '["测试行动"]';};
    await f.click('uaa-generate');assert.equal(f.options().length,1);f.c.chat=[];await f.click('uaa-generate');assert.match(f.status(),/有剧情/);
});
test('切换聊天再切回以及启停插件均丢弃旧响应',async()=>{
    for(const change of [async f=>{f.c.chatId='B';await f.emit('CHAT_CHANGED');f.c.chatId='A';await f.emit('CHAT_CHANGED');},async f=>{await f.change('enabled',false);await f.change('enabled',true);}]){
        const f=fixture(),d=deferred();f.c.generateRaw=()=>d.promise;await f.click('uaa-generate');await change(f);d.resolve('["过期行动"]');await f.flush();assert.equal(f.options().length,0);
    }
});
test('旧聊天失败不覆盖新聊天状态，当前请求失败可重试且保留草稿',async()=>{
    const f=fixture(),d=deferred();f.c.generateRaw=()=>d.promise;f.ids.get('send_textarea').value='草稿';await f.click('uaa-generate');f.c.chatId='B';await f.emit('CHAT_CHANGED');d.reject(new Error('旧错误'));await f.flush();assert.match(f.status(),/聊天已切换/);
    f.c.generateRaw=async()=>{throw new Error('模拟失败');};await f.click('uaa-generate');assert.match(f.status(),/生成失败/);assert.equal(f.ids.get('send_textarea').value,'草稿');
    f.c.generateRaw=async()=>'["重试行动"]';await f.click('uaa-generate');assert.equal(f.options().length,1);
});
test('正文启动、编辑或连接人设改变后旧候选失效',async()=>{
    for(const event of ['GENERATION_STARTED','MESSAGE_EDITED','MAIN_API_CHANGED','PERSONA_CHANGED','CONNECTION_PROFILE_LOADED']){const f=fixture(),d=deferred();f.c.generateRaw=()=>d.promise;await f.click('uaa-generate');await f.emit(event,'normal',{},false);d.resolve('["旧行动"]');await f.flush();assert.equal(f.options().length,0);}
});
test('自动生成默认关闭，开启后等待正文和群聊结束，每条剧情只请求一次',async()=>{
    const f=fixture();let calls=0;f.c.generateRaw=async()=>{calls++;return '["行动"]';};await f.emit('MESSAGE_RECEIVED',0,'normal');await f.tick();assert.equal(calls,0);
    await f.change('auto',true);f.setHostBusy(true);await f.emit('GROUP_WRAPPER_STARTED');await f.emit('MESSAGE_RECEIVED',0,'normal');await f.tick(5000);assert.equal(calls,0);
    f.setHostBusy(false);await f.emit('GENERATION_ENDED');await f.tick();assert.equal(calls,0);await f.emit('GROUP_WRAPPER_FINISHED');await f.tick();assert.equal(calls,1);
    await f.emit('MESSAGE_RECEIVED',0,'normal');await f.tick();assert.equal(calls,1);assert.equal(f.options().length,1);await f.emit('MESSAGE_RECEIVED',0,'quiet');await f.tick();assert.equal(calls,1);
});
test('自动生成停止、关闭和超时后不发送请求',async()=>{
    for(const cancel of [f=>f.emit('GENERATION_STOPPED'),f=>f.change('auto',false),f=>f.tick(91000)]){
        const f=fixture({auto:true});let calls=0;f.c.generateRaw=async()=>{calls++;return '["行动"]';};await f.emit('MESSAGE_RECEIVED',0,'normal');await cancel(f);await f.tick();assert.equal(calls,0);
    }
});
test('快速非流式正文结束后不被启动窗口或残留处理器误阻止',async()=>{const f=fixture();let calls=0;f.c.streamingProcessor={isFinished:false};f.c.generateRaw=async()=>{calls++;return '["新行动"]';};await f.emit('GENERATION_STARTED','normal',{},false);await f.emit('MESSAGE_RECEIVED',0,'normal');await f.click('uaa-generate');assert.equal(calls,1);});

test('独立连接只用逐请求参数，密钥不保存，取消后可重试',async()=>{
    const f=fixture({connection:'custom',apiUrl:'https://example.test/v1',apiModel:'test-model'});
    const d=deferred();let calls=0;
    f.c.ChatCompletionService={processRequest:async(payload,_options,_extract,signal)=>{calls++;assert.equal(payload.model,'test-model');assert.equal(JSON.parse(payload.custom_include_headers).Authorization,'Bearer synthetic-session');assert.ok(signal);return d.promise;}};
    const key=f.ids.get('uaa-api-key');key.value='synthetic-session';key.dispatchEvent({type:'input'});
    assert.equal(f.saves(),0);assert.ok(!JSON.stringify(f.settings()).includes('synthetic-session'));
    await f.click('uaa-generate');await f.click('uaa-generate');assert.equal(calls,1);
    await f.click('uaa-cancel');assert.equal(f.options().length,0);assert.match(f.status(),/取消/);
    f.c.ChatCompletionService.processRequest=async()=>({content:'["独立行动"]'});await f.click('uaa-generate');assert.equal(f.options().length,1);
    d.resolve({content:'["已取消的旧行动"]'});await f.flush();assert.equal(f.options()[0].children[1].textContent,'独立行动');
    await f.change('apiUrl','https://other.test/v1');assert.equal(key.value,'');await f.click('uaa-generate');assert.match(f.status(),/会话密钥/);
});

test('独立请求在聊天或设置变化时取消，测试连接不发送剧情',async()=>{
    const f=fixture({connection:'custom',apiUrl:'http://127.0.0.1:18767/v1',apiModel:'test-model',auth:'none'});
    let sent,signal;const d=deferred();f.c.ChatCompletionService={processRequest:(payload,_options,_extract,s)=>{sent=payload;signal=s;return d.promise;}};
    await f.click('uaa-generate');await f.emit('CHAT_CHANGED');assert.equal(signal.aborted,true);assert.equal(f.options().length,0);
    f.c.ChatCompletionService.processRequest=async(payload)=>{sent=payload;return {content:'OK'};};
    await f.click('uaa-test-connection');assert.equal(sent.max_tokens,16);assert.ok(!JSON.stringify(sent.messages).includes('虚构的测试剧情'));assert.match(f.status(),/测试成功/);
    await f.change('mode','quiet');await f.click('uaa-generate');assert.match(f.status(),/仅支持/);
});
