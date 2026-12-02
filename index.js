import {SYSTEM, literalPrompt, normalizeSettings, clamp, fixedOptions, narrative, fingerprint, buildPrompt, parseOptions} from './core.js';
import {ConnectionError, publicError, requestIndependent} from './connection.js';
import {isGenerating} from '../../../../script.js';
const KEY='user_action_assistant_v1';
const ctx=()=>globalThis.SillyTavern.getContext();
const $id=id=>document.getElementById(id);
let revision=0;
let requestController=null,sessionKey='';
const independentFields=[];
let panel, settingsNode, busy=false, storyBusy=0, groupBusy=false, timer, pending=null, lastAuto='', activeOptions=[], activeFingerprint='', initialized=false;
function settings(){ const all=ctx().extensionSettings; const value=all[KEY]; if(!value||typeof value!=='object'||Array.isArray(value))all[KEY]=normalizeSettings(value);else {const normalized=normalizeSettings(value);for(const key of Object.keys(value))if(!Object.hasOwn(normalized,key))delete value[key];Object.assign(value,normalized);} return all[KEY]; }
function save(){ctx().saveSettingsDebounced();}
function el(tag,attrs={},text=''){const n=document.createElement(tag);for(const [k,v] of Object.entries(attrs)){if(k==='class')n.className=v;else n.setAttribute(k,String(v));}if(text)n.textContent=text;return n;}
function button(text,fn){const n=el('button',{type:'button',class:'menu_button uaa-button'},text);n.addEventListener('click',fn);return n;}
function status(text){const n=$id('uaa-status');if(n)n.textContent=text;}
function isHostBusy(){const stop=$id('mes_stop');return isGenerating()||(Date.now()-storyBusy<3000)||groupBusy||Boolean(stop&&getComputedStyle(stop).display!=='none');}
function hasChat(c){return Boolean((c.chatId??c.getCurrentChatId?.())||narrative(c.chat).length);}
function insert(text){const n=$id('send_textarea');if(!n)return status('未找到酒馆输入框。');const s=settings();if(s.fill==='replace'&&n.value.trim()&&n.value!==text&&!window.confirm('覆盖当前输入框中的草稿？'))return;
    n.value=s.fill==='append'&&n.value.trim()?n.value.replace(/\s+$/,'')+'\n'+text:text;
    n.dispatchEvent(new Event('input',{bubbles:true}));n.focus();n.setSelectionRange(n.value.length,n.value.length);status('已填入输入框，尚未发送。');}
function render(){if(!panel)return;const s=settings();panel.hidden=!s.enabled;$id('uaa-body').hidden=s.collapsed;$id('uaa-toggle').textContent=s.collapsed?'展开':'折叠';
    const d=$id('uaa-dynamic');d.replaceChildren();for(const option of activeOptions){const b=button('',()=>{if(activeFingerprint!==fingerprint(ctx())){invalidate();return status('剧情已经改变，请重新生成。');}insert(option.text);});b.classList.add('uaa-option');b.append(el('strong',{},option.label),el('span',{},option.text));d.append(b);}
    const f=$id('uaa-fixed');f.replaceChildren();for(const option of fixedOptions(s.fixed)){const b=button(option.label,()=>insert(option.text));b.title=option.text;f.append(b);}
    $id('uaa-generate').disabled=busy||!s.enabled;$id('uaa-preview').disabled=!hasChat(ctx());
    if($id('uaa-cancel'))$id('uaa-cancel').disabled=!requestController;
    if($id('uaa-test-connection'))$id('uaa-test-connection').disabled=busy||!s.enabled;
    for(const field of independentFields)field.hidden=s.connection!=='custom';
}
function invalidate(){requestController?.abort();activeOptions=[];activeFingerprint='';render();}
function cancelPending(){clearTimeout(timer);pending=null;}
function schedule(){clearTimeout(timer);if(!pending||!settings().auto||!settings().enabled)return;timer=setTimeout(()=>{
    if(!pending)return;const p=pending;if(Date.now()>p.until){pending=null;return status('自动生成已跳过：酒馆仍忙碌，请手动生成。');}
    const c=ctx();if(fingerprint(c)!==p.fingerprint){pending=null;return;}
    if(busy||isHostBusy()){schedule();return;}pending=null;if(lastAuto===p.fingerprint)return;lastAuto=p.fingerprint;void generate(true);
},850);}
async function generate(auto=false){const s={...settings()},c=ctx();if(busy||!s.enabled)return;if(!hasChat(c)||!narrative(c.chat).length)return status('请先打开有剧情内容的聊天。');if(isHostBusy())return status('正文仍在生成，请结束后再试。');
    if(!auto)cancelPending();const snapshot=fingerprint(c), configRevision=revision;const old=activeFingerprint===snapshot?activeOptions:[];const prompt=literalPrompt(buildPrompt(c,s,old));busy=true;render();status('正在生成行为选项…');
    try{const responseLength=clamp(s.responseLength,200,8000,1400);let raw;
        if(s.connection==='custom'){requestController=new AbortController();render();raw=await requestIndependent(c,s,sessionKey,prompt,requestController.signal);}
        else if(s.mode==='quiet'){if(typeof c.generateQuietPrompt!=='function')throw new ConnectionError('unavailable');raw=await c.generateQuietPrompt({quietPrompt:prompt,responseLength});}
        // Native responseLength temporarily changes shared settings. Raw generation can
        // overlap a player-initiated story request, so inherit its existing token cap.
        else {if(typeof c.generateRaw!=='function')throw new ConnectionError('unavailable');raw=await c.generateRaw({prompt,systemPrompt:SYSTEM,trimNames:false});}
        if(fingerprint(ctx())!==snapshot||!settings().enabled||revision!==configRevision){status('剧情或设置状态已改变，已丢弃过期结果。');return;}
        const list=parseOptions(raw,clamp(s.count,2,10,5));if(!list.length)throw new ConnectionError('format');
        activeOptions=list;activeFingerprint=snapshot;status(`已生成 ${list.length} 个选项${list.length<Number(s.count)?'（少于设定数量）':''}。`);
    }catch(e){if(fingerprint(ctx())===snapshot&&settings().enabled&&revision===configRevision)status('生成失败：'+publicError(e));}
    finally{requestController=null;busy=false;render();if(pending)schedule();}
}
async function testConnection(){
    const s={...settings()};if(busy||!s.enabled)return;
    cancelPending();const configRevision=revision;busy=true;requestController=new AbortController();render();status('正在测试连接（最多输出 16 token）…');
    try {await requestIndependent(ctx(),s,sessionKey,'',requestController.signal,{probe:true});if(revision===configRevision)status('连接测试成功。未发送聊天资料或写入聊天。');}
    catch(error){if(revision===configRevision)status('连接测试失败：'+publicError(error));}
    finally{requestController=null;busy=false;render();if(pending)schedule();}
}
function preview(){const text=literalPrompt(buildPrompt(ctx(),settings(),activeFingerprint===fingerprint(ctx())?activeOptions:[]));const dialog=el('dialog',{class:'uaa-dialog'});const h=el('h3',{},'独立决策提示词预览');const p=el('p',{},'聊天上下文模式还会额外包含酒馆正常构建的提示词；此处只显示插件提供的内容。');const a=el('textarea',{readonly:'',class:'text_pole'});a.value=text;dialog.append(h,p,a,button('关闭',()=>dialog.close()));dialog.addEventListener('close',()=>dialog.remove(),{once:true});document.body.append(dialog);if(dialog.showModal)dialog.showModal();else {dialog.setAttribute('open','');dialog.querySelector('button').onclick=()=>dialog.remove();}}
function mountPanel(){const form=$id('send_form');if(!form)return false;panel=el('section',{id:'uaa-panel'});const head=el('div',{class:'uaa-head'});const toggle=button('折叠',()=>{settings().collapsed=!settings().collapsed;save();render();});toggle.id='uaa-toggle';const gen=button('生成 / 换一批',()=>void generate());gen.id='uaa-generate';const pre=button('提示词',preview);pre.id='uaa-preview';const cancel=button('取消请求',()=>{cancelPending();requestController?.abort();});cancel.id='uaa-cancel';head.append(el('strong',{},'User 行为决策助手'),gen,pre,cancel,toggle);
    const body=el('div',{id:'uaa-body'});body.append(el('div',{id:'uaa-status',role:'status','aria-live':'polite'},'点击生成以获取当前剧情的行为选项。'),el('div',{id:'uaa-dynamic'}),el('small',{},'固定常用选项'),el('div',{id:'uaa-fixed'}));panel.append(head,body);form.parentNode.insertBefore(panel,form);return true;}
function mountSettings(){const host=$id('extensions_settings2')||$id('extensions_settings');if(!host)return false;settingsNode=el('details',{id:'uaa-settings',class:'uaa-settings'});settingsNode.append(el('summary',{},'User 行为决策助手 0.2.0'));
    const s=settings();const field=(key,label,type,help='',choices=[])=>{const wrap=el('label',{class:'uaa-field'});wrap.append(el('span',{},label));let input;
        if(type==='textarea'){input=el('textarea',{class:'text_pole',rows:key==='fixed'?5:4});input.value=s[key];}
        else if(type==='select'){input=el('select',{class:'text_pole'});for(const [v,t] of choices)input.append(el('option',{value:v},t));input.value=s[key];}
        else{input=el('input',{type,class:type==='checkbox'?'':'text_pole'});if(type==='checkbox')input.checked=Boolean(s[key]);else input.value=s[key];}
        input.setAttribute('data-uaa-setting',key);
        input.addEventListener(type==='textarea'?'input':'change',()=>{const s=settings();s[key]=type==='checkbox'?input.checked:type==='number'?Number(input.value):input.value;Object.assign(s,normalizeSettings(s));if(type==='number')input.value=s[key];if(key==='apiUrl'||key==='connection'){sessionKey='';if($id('uaa-api-key'))$id('uaa-api-key').value='';}save();if(key==='enabled'||key==='auto'){if(!s.enabled||!s.auto)cancelPending();}if(!['fixed','fill','auto','collapsed'].includes(key)){revision++;invalidate();status('设置已更新，请重新生成。');}if(key==='fixed'||key==='enabled'||key==='connection')render();});wrap.append(input);if(help)wrap.append(el('small',{},help));settingsNode.append(wrap);return wrap;};
    field('enabled','启用插件','checkbox');field('auto','正文完成后自动生成','checkbox','每次额外调用一次当前模型，默认关闭。');
    field('mode','生成模式','select','独立模式不使用主预设正文指令；上下文模式额外继承酒馆构建的完整聊天提示词，可能与预设冲突。',[['raw','独立决策（推荐）'],['quiet','继承聊天上下文']]);
    field('connection','连接方式','select','独立连接目前仅支持独立决策提示词。',[['current','跟随酒馆当前连接'],['custom','独立 OpenAI 兼容连接']]);
    independentFields.push(field('apiUrl','API Base URL','text','例如 https://example.com/v1；不包含 /chat/completions。修改地址后需重新填写会话密钥。'));
    independentFields.push(field('apiModel','模型 ID','text'));
    independentFields.push(field('auth','认证方式','select','请求通过酒馆内置代理发送，不切换正文连接或密钥。',[['session','本页会话密钥'],['none','无需密钥（本地服务等）']]));
    const keyField=el('label',{class:'uaa-field'}),keyInput=el('input',{id:'uaa-api-key',type:'password',class:'text_pole',autocomplete:'new-password',spellcheck:'false'});
    keyField.append(el('span',{},'API Key（仅本页有效）'),keyInput,el('small',{},'仅保存在页面内存中，刷新后需重新填写；不写入插件设置或浏览器存储。'));
    keyInput.addEventListener('input',()=>{sessionKey=keyInput.value;revision++;invalidate();status('会话密钥已更新，未保存到设置。');});settingsNode.append(keyField);independentFields.push(keyField);
    const temperatureField=field('temperature','独立连接 temperature（0–2）','number');temperatureField.children[1].setAttribute('step','0.1');independentFields.push(temperatureField);
    independentFields.push(field('requestTimeout','独立请求超时（5–180 秒）','number'));
    const testRow=el('div',{class:'uaa-field'}),testButton=button('测试连接（少量生成）',()=>void testConnection());testButton.id='uaa-test-connection';testRow.append(testButton,el('small',{},'点击会发送一次最多输出 16 token 的生成请求，可能产生费用；只发送测试文字。'));settingsNode.append(testRow);independentFields.push(testRow);
    field('preference','User 偏好','textarea','描述倾向、价值观、想要的剧情走向。');field('rules','User 行为规则','textarea','描述必须遵守的规则，可逐条填写。');field('extra','其他提示词 / 手动总结','textarea','可使用酒馆宏；仅用于行为选项请求。');
    field('summary','读取已有内置 Summarize 总结','checkbox');field('persona','读取 User 人设','checkbox');field('card','读取单人角色卡描述、性格、场景','checkbox');
    field('injectionKeys','额外扩展注入键（每行一个）','textarea','只读取指定键，不执行脚本。点击下方按钮查看当前键。');
    const keys=el('div',{class:'uaa-keys'});settingsNode.append(button('查看当前可用注入键',()=>{keys.textContent=Object.entries(ctx().extensionPrompts||{}).map(([k,v])=>`${k}${v?.value?'':'（空或非文本）'}`).join('\n')||'当前无扩展注入。';}),keys);
    field('count','生成选项数（2–10）','number');field('recent','最近消息条数（1–20）','number','包含 User 和 AI 的普通消息。');field('historyChars','历史字符上限（1000–60000）','number','优先保留最近文字，非 token 上限。');field('responseLength','最大输出 token（200–8000）','number','用于独立连接和原生上下文模式；跟随当前连接的独立决策沿用正文连接上限。');
    field('format','候选形式','select','行动意图适合自由代写和演绎展开。',[['intent','行动意图'],['speech','直接台词'],['mixed','混合']]);field('fill','填入方式','select','覆盖非空草稿时会确认。',[['append','追加（保留草稿）'],['replace','覆盖']]);field('fixed','常用选项（每行：名称|实际文本）','textarea','不含 | 时整行既是名称又是内容；留空则不显示固定选项。');host.append(settingsNode);return true;
}
function bindEvents(){
    const c=ctx(),ev=c.eventTypes||c.event_types||{},on=(k,f)=>{if(ev[k])c.eventSource.on(ev[k],f);};
    on('GENERATION_STARTED',(type,_opts,dryRun)=>{if(!dryRun&&type!=='quiet'){storyBusy=Date.now();revision++;cancelPending();invalidate();status('正文已开始生成，旧行为选项已失效。');}});
    on('GENERATION_ENDED',()=>{storyBusy=0;if(pending)schedule();});
    on('GENERATION_STOPPED',()=>{storyBusy=0;cancelPending();});
    on('GROUP_WRAPPER_STARTED',()=>{groupBusy=true;});on('GROUP_WRAPPER_FINISHED',()=>{groupBusy=false;if(pending)schedule();});
    on('CHAT_CHANGED',()=>{revision++;cancelPending();lastAuto='';storyBusy=0;groupBusy=false;invalidate();status('聊天已切换，请生成新选项。');});
    for(const event of ['MAIN_API_CHANGED','CONNECTION_PROFILE_LOADED','PRESET_CHANGED','PERSONA_CHANGED','PERSONA_UPDATED'])on(event,()=>{revision++;cancelPending();lastAuto='';invalidate();status('连接或人设已改变，请重新生成。');});
    for(const event of ['MESSAGE_SENT','MESSAGE_EDITED','MESSAGE_DELETED','MESSAGE_SWIPED','MESSAGE_UPDATED','MESSAGE_SWIPE_DELETED'])on(event,()=>{revision++;invalidate();if(pending&&fingerprint(ctx())!==pending.fingerprint)cancelPending();});
    on('MESSAGE_RECEIVED',(id,type)=>{if(type==='quiet'||type==='first_message')return;const c=ctx(),m=c.chat?.[Number(id)]??c.chat?.at(-1);if(!m||m.is_user||m.is_system||!String(m.mes||'').trim())return;storyBusy=0;const snapshot=fingerprint(c);if(lastAuto===snapshot)return;revision++;invalidate();if(settings().auto&&settings().enabled){pending={fingerprint:snapshot,until:Date.now()+90000};schedule();}else status('剧情已更新，点击生成获取新选项。');});
}
function init(){if(initialized)return true;if(!globalThis.SillyTavern?.getContext||!$id('send_form')||!($id('extensions_settings2')||$id('extensions_settings')))return false;settings();mountPanel();mountSettings();bindEvents();initialized=true;render();return true;}
function boot(){if(init())return;let tries=0;const t=setInterval(()=>{if(init()||++tries>100)clearInterval(t);},200);}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
