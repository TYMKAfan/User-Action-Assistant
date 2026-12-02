import http from 'node:http';

// Synthetic credentials only; responses and reports never contain real keys.
export const SESSION_KEY='synthetic-session-only-key';
export const STORY_KEY='synthetic-story-only-key';
export async function startMockApi(nonce){
    let mode='ok';const requests=[],held=new Set();
    const server=http.createServer(async(req,res)=>{
        const chunks=[];for await(const chunk of req)chunks.push(chunk);
        let body={};try{body=JSON.parse(Buffer.concat(chunks).toString()||'{}');}catch{res.writeHead(400).end();return;}
        if(req.url==='/__test__/control'){
            if(req.headers['x-test-nonce']!==nonce){res.writeHead(403).end();return;}
            if(req.method==='POST')mode=body.mode||'ok';
            res.setHeader('Content-Type','application/json');res.end(JSON.stringify({mode,requests}));return;
        }
        if(!/\/(?:v1\/)?chat\/completions$/.test(req.url)){res.writeHead(404).end();return;}
        const authorization=req.headers.authorization||'';
        const record={model:body.model,max_tokens:body.max_tokens,temperature:body.temperature,messages:body.messages,
            path:req.url,credential:authorization===`Bearer ${SESSION_KEY}`?'session':authorization===`Bearer ${STORY_KEY}`?'story':authorization===''?'none':'unexpected',aborted:false};
        requests.push(record);
        let timer;res.on('close',()=>{clearTimeout(timer);held.delete(res);if(!res.writableEnded)record.aborted=true;});
        const independent=body.model==='independent-test-model';
        if(independent&&mode==='hold'){held.add(res);return;}
        if(independent&&mode==='unauthorized'){res.writeHead(401,{'Content-Type':'application/json'}).end('{"error":{"message":"Synthetic authorization failure"}}');return;}
        if(independent&&mode==='malformed'){res.writeHead(200,{'Content-Type':'application/json'}).end('not-json');return;}
        let content=body.max_tokens===16?'OK':independent?'[{"label":"观察","text":"先观察独立连接测试场景。"},{"label":"询问","text":"询问虚构人物的情况。"}]':'虚构正文测试回复。';
        if(independent&&mode==='empty')content='';
        if(independent&&mode==='unparseable')content='普通文本，并非行为选项。';
        res.writeHead(200,{'Content-Type':'application/json'}).end(JSON.stringify({choices:[{message:{role:'assistant',content},finish_reason:'stop'}]}));
    });
    await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
    return {url:`http://127.0.0.1:${server.address().port}`,close:async()=>{
        for(const res of held)res.destroy();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
    }};
}
