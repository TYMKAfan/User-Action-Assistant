import {SYSTEM, clamp} from './core.js';

const messages={
    url:'请填写有效的 HTTP(S) API Base URL，不包含账号、密码、查询参数或片段。',
    endpoint:'Base URL 请填写到 /v1 等根路径，不要包含 /chat/completions。',
    model:'请填写有效的模型 ID。',
    key:'请填写本页会话密钥，或明确选择“无需密钥”。',
    unsupported:'独立连接仅支持“独立决策”提示词模式，请调整生成模式或连接方式。',
    unavailable:'当前酒馆版本缺少独立请求接口，请使用 SillyTavern 1.19.1 或跟随当前连接。',
    cancelled:'请求已取消。',
    timeout:'请求超时，请检查连接或调整超时设置。',
    response:'服务未返回可识别的文本，请检查模型和接口兼容性。',
    format:'无法识别返回的行为选项，请重试。',
    network:'请求失败，请检查地址、模型、密钥及服务状态后重试。',
};
export class ConnectionError extends Error {
    constructor(code){super(messages[code]||messages.network);this.name='ConnectionError';this.code=code;}
}
export const publicError = error => error instanceof ConnectionError?error.message:messages.network;

export function apiBaseUrl(value){
    if(String(value||'').length>2048||/[\x00-\x1f\x7f]/.test(String(value||'')))throw new ConnectionError('url');
    let url;
    try {url=new URL(String(value||'').trim());}catch{throw new ConnectionError('url');}
    if(!['http:','https:'].includes(url.protocol)||!url.hostname||url.username||url.password||url.search||url.hash)
        throw new ConnectionError('url');
    if(/\/chat\/completions\/?$/i.test(url.pathname))throw new ConnectionError('endpoint');
    return url.href.replace(/\/+$/,'');
}

export function independentPayload(settings,sessionKey,prompt,{probe=false}={}){
    if(settings.mode!=='raw')throw new ConnectionError('unsupported');
    const custom_url=apiBaseUrl(settings.apiUrl);
    const model=String(settings.apiModel||'').trim();
    if(!model||model.length>200||/[\x00-\x1f\x7f]/.test(model))throw new ConnectionError('model');
    const key=String(sessionKey||'').trim();
    if(settings.auth!=='none'&&(!key||key.length>8192||/[\x00-\x1f\x7f]/.test(key)))throw new ConnectionError('key');
    return {
        chat_completion_source:'custom',custom_url,model,stream:false,
        messages:probe?[{role:'user',content:'连接测试：只回复 OK。'}]:[{role:'system',content:SYSTEM},{role:'user',content:prompt}],
        max_tokens:probe?16:clamp(settings.responseLength,200,8000,1400),
        temperature:probe?0:settings.temperature,
        top_p:1,presence_penalty:0,frequency_penalty:0,n:1,
        custom_prompt_post_processing:'',
        // Native IDs are UUIDs. A non-UUID sentinel prevents fallback to the
        // story's active CUSTOM secret, including for a keyless local service.
        secret_id:'uaa-session-only-no-native-secret',
        // JSON is valid YAML. The native custom proxy merges these headers last.
        // Keep the credential out of extensionSettings and provider request bodies.
        custom_include_headers:JSON.stringify({Authorization:settings.auth==='none'?'':`Bearer ${key}`}),
    };
}

export async function requestIndependent(context,settings,sessionKey,prompt,signal,options={}){
    if(signal?.aborted)throw new ConnectionError('cancelled');
    const payload=independentPayload(settings,sessionKey,prompt,options);
    if(typeof context.ChatCompletionService?.processRequest!=='function')throw new ConnectionError('unavailable');
    const controller=new AbortController();
    let timer,abortListener;
    const interrupted=new Promise((_,reject)=>{
        abortListener=()=>{controller.abort();reject(new ConnectionError('cancelled'));};
        signal?.addEventListener('abort',abortListener,{once:true});
        timer=setTimeout(()=>{controller.abort();reject(new ConnectionError('timeout'));},clamp(settings.requestTimeout,5,180,60)*1000);
    });
    try {
        if(signal?.aborted)throw new ConnectionError('cancelled');
        const response=await Promise.race([
            context.ChatCompletionService.processRequest(payload,{},true,controller.signal),interrupted,
        ]);
        if(typeof response?.content!=='string'||!response.content.trim())throw new ConnectionError('response');
        return response.content;
    } catch(error){
        if(error instanceof ConnectionError)throw error;
        if(signal?.aborted)throw new ConnectionError('cancelled');
        throw new ConnectionError('network');
    } finally {
        clearTimeout(timer);signal?.removeEventListener('abort',abortListener);
    }
}
