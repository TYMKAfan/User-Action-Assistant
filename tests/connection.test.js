import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mock} from 'node:test';
import {DEFAULTS,normalizeSettings} from '../core.js';
import {apiBaseUrl,independentPayload,requestIndependent,ConnectionError,publicError} from '../connection.js';

const settings={...DEFAULTS,connection:'custom',apiUrl:'https://example.test/v1/',apiModel:'independent-model',temperature:0.35};
test('独立配置迁移保留旧模式，边界明确且不持久化密钥',()=>{
    const migrated=normalizeSettings({mode:'quiet',temperature:'0.35',requestTimeout:999,apiKey:'synthetic',sessionKey:'synthetic'});
    assert.equal(migrated.connection,'current');assert.equal(migrated.mode,'quiet');assert.equal(migrated.temperature,0.35);assert.equal(migrated.requestTimeout,180);assert.equal(migrated.settingsVersion,2);
    assert.equal(migrated.apiKey,undefined);assert.equal(migrated.sessionKey,undefined);
});
test('Base URL 拒绝嵌入凭据、查询参数、非 HTTP 协议及完整补全端点',()=>{
    assert.equal(apiBaseUrl(settings.apiUrl),'https://example.test/v1');
    for(const url of ['bad','file:///test','https://name:pass@example.test/v1','https://example.test/v1?key=synthetic','https://example.test/v1#part','https://example.test/v1/chat/completions','https:\n//example.test'])assert.throws(()=>apiBaseUrl(url),ConnectionError);
});
test('请求独立构造，显式屏蔽活动密钥且 Key 仅放认证头',()=>{
    const payload=independentPayload(settings,'synthetic-token','剧情资料');
    assert.equal(payload.secret_id,'uaa-session-only-no-native-secret');assert.equal(payload.custom_url,'https://example.test/v1');assert.equal(payload.temperature,0.35);assert.equal(payload.messages[1].content,'剧情资料');
    assert.equal(JSON.parse(payload.custom_include_headers).Authorization,'Bearer synthetic-token');assert.ok(!JSON.stringify(payload.messages).includes('synthetic-token'));
    assert.equal(JSON.parse(independentPayload({...settings,auth:'none'},'unused','prompt').custom_include_headers).Authorization,'');
    assert.throws(()=>independentPayload(settings,'','prompt'),/会话密钥/);assert.throws(()=>independentPayload(settings,'token\r\nheader','prompt'),/会话密钥/);
    assert.throws(()=>independentPayload({...settings,mode:'quiet'},'token','prompt'),/仅支持/);
});
test('连接测试只发测试文字，且不依赖正文连接设置',async()=>{
    const host={chatCompletionSettings:{model:'story-model',temperature:1.5},ChatCompletionService:{processRequest:async(data,options,extract,signal)=>{
        assert.deepEqual(options,{});assert.equal(extract,true);assert.ok(signal);assert.equal(data.model,'independent-model');assert.equal(data.max_tokens,16);assert.equal(data.messages.length,1);assert.ok(!JSON.stringify(data).includes('private story'));return {content:'OK'};
    }}};
    const before=JSON.stringify(host.chatCompletionSettings);
    assert.equal(await requestIndependent(host,settings,'synthetic','private story',null,{probe:true}),'OK');assert.equal(JSON.stringify(host.chatCompletionSettings),before);
});
test('HTTP/解析失败仅显示固定错误，不泄露服务端返回的凭据',async()=>{
    const host={ChatCompletionService:{processRequest:async()=>{throw new Error('synthetic-secret remote response');}}};
    await assert.rejects(requestIndependent(host,settings,'synthetic','prompt'),e=>e.code==='network'&&!e.message.includes('synthetic-secret'));
    host.ChatCompletionService.processRequest=async()=>({reasoning:'no content'});
    await assert.rejects(requestIndependent(host,settings,'synthetic','prompt'),e=>e.code==='response');
    assert.ok(!publicError(new Error('sensitive')).includes('sensitive'));
});
test('取消仅中断独立请求，包括开始前已取消的情况',async()=>{
    const parent=new AbortController();let ownSignal;
    const host={ChatCompletionService:{processRequest:(_data,_opts,_extract,signal)=>{ownSignal=signal;return new Promise(()=>{});}}};
    const running=requestIndependent(host,settings,'synthetic','prompt',parent.signal);parent.abort();
    await assert.rejects(running,e=>e.code==='cancelled');assert.equal(ownSignal.aborted,true);
    await assert.rejects(requestIndependent(host,settings,'synthetic','prompt',parent.signal),e=>e.code==='cancelled');
});
test('超时即使底层未响应也恢复，不暴露响应内容',async()=>{
    mock.timers.enable({apis:['setTimeout']});
    try{const host={ChatCompletionService:{processRequest:()=>new Promise(()=>{})}};const running=requestIndependent(host,{...settings,requestTimeout:5},'synthetic','prompt');mock.timers.tick(5001);await assert.rejects(running,e=>e.code==='timeout');}
    finally{mock.timers.reset();}
});
