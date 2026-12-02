import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {SESSION_KEY,STORY_KEY} from './mock-api.mjs';

const base=process.env.ST_TEST_URL,mockUrl=process.env.ST_MOCK_URL,nonce=process.env.ST_TEST_NONCE;
if(!base||!/^http:\/\/127\.0\.0\.1:\d+$/.test(base)||!mockUrl||!nonce)throw new Error('Missing owned test fixture');
if((await (await fetch(base+'/uaa-test-isolation.json')).json()).nonce!==nonce)throw new Error('Unverified test instance');
const {chromium}=createRequire(import.meta.url)(process.env.ST_PLAYWRIGHT_MODULE);
const browser=await chromium.launch({headless:true,executablePath:process.env.ST_CHROMIUM_PATH});
const page=await browser.newPage({viewport:{width:1100,height:850}});
const checks=[],errors=[];
const check=(name,value)=>{assert.ok(value,name);checks.push(name);console.log('PASS '+name);};
page.on('pageerror',error=>errors.push(error.message));
await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
const control=async mode=>{
    const response=await fetch(mockUrl+'/__test__/control',{method:mode?'POST':'GET',headers:{'Content-Type':'application/json','X-Test-Nonce':nonce},body:mode?JSON.stringify({mode}):undefined});
    assert.equal(response.status,200);return response.json();
};
const input=key=>page.locator(`[data-uaa-setting="${key}"]`);
const set=async(key,value)=>input(key).evaluate((n,value)=>{if(n.type==='checkbox')n.checked=value;else n.value=value;n.dispatchEvent(new Event(n.tagName==='TEXTAREA'?'input':'change',{bubbles:true}));},value);
const status=()=>page.locator('#uaa-status').innerText();
const setDraft=async value=>{await page.locator('#send_textarea').evaluate((n,value)=>{n.value=value;n.dispatchEvent(new Event('input',{bubbles:true}));},value);assert.equal(await page.locator('#send_textarea').inputValue(),value);};
const waitDone=()=>page.waitForFunction(()=>!document.getElementById('uaa-generate').disabled);
const waitReady=async()=>{
    await page.evaluate(async()=>{window.__uaaLoader=(await import('/scripts/action-loader.js')).loader;window.__uaaNativeGenerating=(await import('/script.js')).isGenerating;});
    await page.waitForFunction(()=>!window.__uaaLoader.isBlocking());
};
const settings=()=>page.evaluate(()=>SillyTavern.getContext().extensionSettings.user_action_assistant_v1);
const storyState=()=>page.evaluate(()=>JSON.stringify(SillyTavern.getContext().chatCompletionSettings));
const secretState=()=>page.evaluate(async()=>{const c=SillyTavern.getContext();return (await (await fetch('/api/secrets/read',{method:'POST',headers:c.getRequestHeaders(),body:'{}'})).json()).api_key_custom;});
const waitRequest=async count=>{const deadline=Date.now()+5000;while(Date.now()<deadline){const result=await control();if(result.requests.length>count)return result.requests.at(-1);await new Promise(r=>setTimeout(r,30));}throw new Error('Mock request not received');};
try{
    await page.goto(base,{waitUntil:'domcontentloaded'});await page.waitForSelector('#uaa-panel');
    await waitReady();
    await page.evaluate(async({mockUrl,storyKey})=>{
        const c=SillyTavern.getContext();await c.getCharacters();
        window.__uaaStoryReceived=0;window.__uaaLifecycle=[];
        for(const name of ['GENERATION_STARTED','GENERATION_ENDED','MESSAGE_RECEIVED','GROUP_WRAPPER_STARTED','GROUP_WRAPPER_FINISHED'])c.eventSource.on(c.eventTypes[name],(id,type)=>{
            const current=SillyTavern.getContext();const m=current.chat?.[Number(id)]??current.chat?.at(-1);
            window.__uaaLifecycle.push({name,time:Date.now(),generationType:typeof id==='string'?id:null,type:typeof type==='string'?type:null,user:!!m?.is_user,system:!!m?.is_system,length:String(m?.mes||'').length});
            if(name==='MESSAGE_RECEIVED'&&type!=='quiet'&&type!=='first_message'&&m&&!m.is_user&&!m.is_system&&String(m.mes||'').trim())window.__uaaStoryReceived++;
        });
        const id=SillyTavern.getContext().characters.findIndex(x=>x.name==='UAA_Isolated_Test');
        await c.selectCharacterById(String(id));
        $('#main_api').val('openai').trigger('change');
        const s=c.chatCompletionSettings;s.chat_completion_source='custom';s.custom_url=mockUrl+'/story/v1';s.custom_model='story-test-model';s.temperature=1.3;s.openai_max_tokens=777;s.stream_openai=false;
        const script=await import('/script.js');script.setOnlineStatus('Valid');
        const response=await fetch('/api/secrets/write',{method:'POST',headers:c.getRequestHeaders(),body:JSON.stringify({key:'api_key_custom',value:storyKey,label:'Synthetic story credential'})});
        if(!response.ok)throw new Error('Synthetic story key setup failed');
    },{mockUrl,storyKey:STORY_KEY});
    await page.waitForFunction(()=>SillyTavern.getContext().characterId!==undefined&&SillyTavern.getContext().chat.length>0);
    await page.locator('#uaa-settings').evaluate(n=>n.open=true);
    await set('connection','current');check('跟随当前连接时隐藏独立连接字段',await input('apiUrl').evaluate(n=>n.parentElement.hidden&&getComputedStyle(n.parentElement).display==='none'));
    await set('auto',false);await set('mode','raw');await set('connection','custom');await set('apiUrl',mockUrl+'/independent/v1');await set('apiModel','independent-test-model');await set('temperature','0.4');await set('responseLength','640');await set('auth','session');
    // Native settings drawer can be closed; interact through actual DOM input events.
    await page.locator('#uaa-api-key').evaluate((n,key)=>{n.value=key;n.dispatchEvent(new Event('input',{bubbles:true}));},SESSION_KEY);
    const initialStory=await storyState(),initialSecrets=await secretState();
    await setDraft('应当保留的虚构草稿');
    let before=(await control()).requests.length;
    await page.locator('#uaa-generate').click();await waitDone();
    let last=(await control()).requests.at(-1);
    check('独立请求经真实酒馆代理抵达本地模拟 API',last?.path==='/independent/v1/chat/completions'&&last.credential==='session'&&last.model==='independent-test-model');
    check('独立采样与输出上限逐请求生效',last.max_tokens===640&&last.temperature===0.4);
    check('独立生成成功且草稿保持',await page.locator('#uaa-dynamic button').count()===2&&await page.locator('#send_textarea').inputValue()==='应当保留的虚构草稿');
    check('正文配置和活动密钥均未改变',await storyState()===initialStory&&JSON.stringify(await secretState())===JSON.stringify(initialSecrets));
    await page.evaluate(async()=>{SillyTavern.getContext().chatCompletionSettings.chat_completion_source='claude';(await import('/script.js')).setOnlineStatus('no_connection');});
    await page.locator('#uaa-generate').click();await waitDone();check('正文未连接且使用其他来源时独立连接仍可用',await page.locator('#uaa-dynamic button').count()===2);
    await page.evaluate(async()=>{SillyTavern.getContext().chatCompletionSettings.chat_completion_source='custom';(await import('/script.js')).setOnlineStatus('Valid');});
    check('会话 Key 未写入插件设置',!JSON.stringify(await settings()).includes(SESSION_KEY));
    await page.locator('#uaa-preview').click();const preview=await page.locator('.uaa-dialog textarea').inputValue();check('提示词预览不包含会话 Key',!preview.includes(SESSION_KEY));await page.locator('.uaa-dialog button').click();
    await page.locator('#uaa-test-connection').evaluate(n=>n.click());await waitDone();last=(await control()).requests.at(-1);
    check('连接测试只发一次最多 16 token 的测试文字',last.max_tokens===16&&last.messages.length===1&&last.messages[0].content==='连接测试：只回复 OK。'&&(await status()).includes('测试成功'));
    await set('mode','quiet');before=(await control()).requests.length;await page.locator('#uaa-generate').click();await waitDone();check('不支持的提示词组合明确报错且不回退',/仅支持/.test(await status())&&(await control()).requests.length===before);await set('mode','raw');
    await control('unauthorized');await page.locator('#uaa-generate').click();await waitDone();check('真实代理认证失败提示不包含密钥',/生成失败/.test(await status())&&!(await status()).includes(SESSION_KEY));
    await control('malformed');await page.locator('#uaa-generate').click();await waitDone();check('服务端非法 JSON 可恢复',/生成失败/.test(await status()));
    await control('empty');await page.locator('#uaa-generate').click();await waitDone();check('空响应明确失败',/文本/.test(await status()));
    await control('unparseable');await page.locator('#uaa-generate').click();await waitDone();check('非选项文本明确失败',/行为选项/.test(await status()));
    await control('ok');await page.locator('#uaa-generate').click();await waitDone();check('连续失败后可以正常重试',await page.locator('#uaa-dynamic button').count()===2);
    await control('hold');before=(await control()).requests.length;await page.locator('#uaa-generate').click();await waitRequest(before);await page.locator('#uaa-cancel').click();await waitDone();check('取消独立请求后恢复可用',/取消/.test(await status()));
    before=(await control()).requests.length;await page.locator('#uaa-generate').click();await waitRequest(before);await page.evaluate(async()=>{const c=SillyTavern.getContext();await c.eventSource.emit(c.eventTypes.CHAT_CHANGED);});await waitDone();check('切换聊天取消在途独立请求并清除候选',await page.locator('#uaa-dynamic button').count()===0);
    await set('requestTimeout','5');before=(await control()).requests.length;await page.locator('#uaa-generate').click();await waitRequest(before);await waitDone();check('真实网络等待超时后恢复',/超时/.test(await status()));
    // Story requests must remain usable while the assistant owns a held request.
    before=(await control()).requests.length;await page.locator('#uaa-generate').click();await waitRequest(before);
    const chatLength=await page.evaluate(()=>SillyTavern.getContext().chat.length);
    const receivedBefore=await page.evaluate(()=>window.__uaaStoryReceived);
    await setDraft('玩家主动发送的并发测试。');await page.locator('#send_but').click();
    await page.waitForFunction(n=>SillyTavern.getContext().chat.length>=n+2,chatLength);await waitDone();last=(await control()).requests.at(-1);
    check('正文并发使用自己的模型、输出上限与活动密钥',last.model==='story-test-model'&&last.max_tokens===777&&last.credential==='story');
    check('正文开始后独立旧请求已取消且无旧候选',await page.locator('#uaa-dynamic button').count()===0);
    await page.waitForFunction(count=>window.__uaaStoryReceived>count,receivedBefore);
    await page.waitForFunction(()=>!window.__uaaNativeGenerating()&&getComputedStyle(document.getElementById('mes_stop')).display==='none');
    const idleState=await page.evaluate(()=>({streamingProcessorPresent:Boolean(SillyTavern.getContext().streamingProcessor),processorFinished:SillyTavern.getContext().streamingProcessor?.isFinished??null}));
    await control('ok');await set('auth','none');await page.locator('#uaa-generate').click();await waitDone();last=(await control()).requests.at(-1);check('无密钥服务不会借用正文活动密钥',last.credential==='none'&&await page.locator('#uaa-dynamic button').count()===2);
    await set('auth','session');await page.waitForTimeout(1500);await page.reload();await page.waitForSelector('#uaa-panel');await waitReady();
    check('独立参数持久化而 Key 刷新后清空',(await settings()).apiModel==='independent-test-model'&&await page.locator('#uaa-api-key').inputValue()==='');
    // Open the fixture character again; a reload intentionally does not assume chat state.
    await page.evaluate(async()=>{const c=SillyTavern.getContext();await c.getCharacters();const id=SillyTavern.getContext().characters.findIndex(x=>x.name==='UAA_Isolated_Test');await c.selectCharacterById(String(id));});
    await page.waitForFunction(()=>SillyTavern.getContext().chat.length>0&&SillyTavern.getContext().characterId!==undefined);
    before=(await control()).requests.length;await page.locator('#uaa-generate').click();await waitDone();check('刷新后缺少 Key 时不向服务器发请求',/会话密钥/.test(await status())&&(await control()).requests.length===before);
    await page.locator('#uaa-settings').evaluate(n=>n.open=true);await page.locator('#uaa-api-key').evaluate((n,key)=>{n.value=key;n.dispatchEvent(new Event('input',{bubbles:true}));},SESSION_KEY);
    await set('apiUrl',mockUrl+'/another/v1');check('更换 API 地址清空旧会话密钥',await page.locator('#uaa-api-key').inputValue()==='');
    check('测试全程未替换正文活动凭据',JSON.stringify(await secretState())===JSON.stringify(initialSecrets));
    await page.setViewportSize({width:390,height:844});await page.locator('#uaa-fixed button').first().click();
    check('移动视口面板无横向越界',await page.locator('#uaa-panel').evaluate(n=>n.getBoundingClientRect().width<=390));
    check('无页面脚本异常',errors.length===0);
    await mkdir('test-results',{recursive:true});await writeFile('test-results/independent-integration.json',JSON.stringify({sillyTavern:'1.19.1',checks,modelResponses:'local-mock-api',idleState,errors},null,2));
    await page.screenshot({path:'test-results/independent-mobile.png',animations:'disabled'});
}catch(error){
    console.error('Independent integration failed:',error.message,'status:',await status().catch(()=>''));
    console.error('Synthetic lifecycle diagnostic:',JSON.stringify(await page.evaluate(async()=>({events:window.__uaaLifecycle?.slice(-12),now:Date.now(),nativeBusy:(await import('/script.js')).isGenerating(),stop:getComputedStyle(document.getElementById('mes_stop')).display,group:SillyTavern.getContext().groupId,stream:SillyTavern.getContext().streamingProcessor?.isFinished??null}))));
    await mkdir('test-results',{recursive:true});await page.screenshot({path:'test-results/independent-failure.png'});throw error;
}finally{await browser.close();}
