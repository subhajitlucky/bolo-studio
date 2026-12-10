import assert from 'node:assert/strict';
import {once} from 'node:events';
import test from 'node:test';
import {makeServer} from './server.mjs';
test('live local routes map to Sarvam, keep the key server-side, and reject cross-origin requests',async t=>{
 const calls=[];
 const server=makeServer({key:'mock-key',fetcher:async(url,req)=>{
   calls.push([url,req]);
   return Response.json(url.endsWith('/speech-to-text')?{transcript:'ନମସ୍କାର',language_code:'od-IN'}:url.endsWith('/translate')?{translated_text:'Hello'}:{audios:['UklGRg==']});
 }});
 server.listen(0,'127.0.0.1');await once(server,'listening');t.after(()=>server.close());
 const root='http://127.0.0.1:'+server.address().port;
 const post=(endpoint,body,type='application/json',extra={})=>fetch(root+'/api/'+endpoint,{method:'POST',body,headers:{'content-type':type,...extra}});
 const home=await (await fetch(root)).text();assert.match(home,/Bolo Studio/);assert.doesNotMatch(home,/mock-key/);
 assert.deepEqual(await (await fetch(root+'/api/status')).json(),{voiceEnabled:true});
 assert.deepEqual(await (await post('transcribe','audio bytes','audio/webm')).json(),{text:'ନମସ୍କାର',language:'od-IN'});
 assert.equal(calls[0][0],'https://api.sarvam.ai/speech-to-text');assert.equal(calls[0][1].body.get('model'),'saaras:v4');
 assert.equal(calls[0][1].body.get('file').name,'clip.webm');assert.equal(calls[0][1].headers['api-subscription-key'],'mock-key');
 assert.deepEqual(await (await post('translate',JSON.stringify({text:'ନମସ୍କାର',language:'en-IN'}))).json(),{text:'Hello'});
 assert.equal(calls[1][0],'https://api.sarvam.ai/translate');
 assert.deepEqual(JSON.parse(calls[1][1].body),{input:'ନମସ୍କାର',model:'sarvam-translate:v1',source_language_code:'auto',target_language_code:'en-IN'});
 assert.deepEqual(await (await post('speak',JSON.stringify({text:'ନମସ୍କାର',language:'od-IN'}))).json(),{wav:'UklGRg=='});
 assert.equal(JSON.parse(calls[2][1].body).language_code,'od-IN');assert.equal(calls[2][0],'https://api.sarvam.ai/text-to-speech');
 assert.equal((await post('speak','{}','application/json',{origin:'https://other.example'})).status,403);
 assert.equal((await post('transcribe','x','text/html')).status,415);
 assert.equal((await post('translate',JSON.stringify({text:'Hello',language:'oops'}))).status,400);
 assert.equal(calls.length,3);
});
