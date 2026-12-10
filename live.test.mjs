import assert from 'node:assert/strict';
import {once,EventEmitter} from 'node:events';
import test from 'node:test';
import WebSocket from 'ws';
import {makeServer} from './server.mjs';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';

test('two-way interpretation streams partials, then finalizes short turns', {timeout:6000}, async t=>{
 const provider=[];
 const app=makeServer({key:'demo-secret',liveConnect:(url,options)=>{
  const sock=new EventEmitter();sock.readyState=1;sock.bufferedAmount=0;
  assert.equal(url.hostname,'api.sarvam.ai');assert.equal(url.searchParams.get('endpointing'),'manual');
  assert.equal(options.headers['api-subscription-key'],'demo-secret');
  const seen=[];provider.push({url,seen});
  sock.close=()=>{sock.readyState=3;};
  sock.send=input=>{
   const m=JSON.parse(input);seen.push(m);
   if(m.event==='audio_input')sock.emit('message',JSON.stringify({event:'transcript.partial',text:'hello'}));
   if(m.event==='speech_end')sock.emit('message',JSON.stringify({event:'transcript.final',text:'hello there'}));
  };
  setImmediate(()=>sock.emit('message',JSON.stringify({event:'session.begin'})));
  return sock;
 }});
 app.listen(0,'127.0.0.1');await once(app,'listening');t.after(()=>app.close());
 const host='127.0.0.1:'+app.address().port;
 const res=await fetch('http://'+host+'/live');assert.match(await res.text(),/Live Interpreter/);
 assert.match(res.headers.get('content-security-policy'),/script-src 'self'/);
 for(const lang of ['od-IN','hi-IN']){
  const result=await new Promise((resolve,reject)=>{
    const ws=new WebSocket('ws://'+host+'/api/live?from='+lang+(lang==='hi-IN'?'&fast=1':''),{origin:'http://'+host});
    const seen=[];ws.on('error',reject);ws.on('message',raw=>{
      const msg=JSON.parse(raw);seen.push(msg);
      if(msg.event==='ready')ws.send(Buffer.alloc(3200,12));
      if(msg.event==='partial')ws.send('stop');
    });
    ws.on('close',()=>resolve(seen));
  });
  assert.deepEqual(result.map(m=>m.event),['ready','partial','final']);
  assert.equal(result[2].text,'hello there');
 }
 assert.equal(provider[0].url.searchParams.get('language_code'),'or-IN');
 assert.equal(provider[1].url.searchParams.get('language_code'),'hi-IN');
 assert.equal(provider[0].url.searchParams.get('stream_type'),'balanced');
 assert.equal(provider[1].url.searchParams.get('stream_type'),'fast');
 assert.equal(Buffer.from(provider[0].seen[1].audio,'base64').length,3200);
 assert.deepEqual(provider[0].seen.map(m=>m.event),['speech_start','audio_input','speech_end']);
 const denied=new WebSocket('ws://'+host+'/api/live?from=od-IN',{origin:'https://elsewhere.example'});
 const [error]=await once(denied,'error');assert.match(error.message,/403/);
 assert.equal(provider.length,2);
});

test('worklet emits 16 kHz PCM from both common browser sample rates',async()=>{
 const js=await readFile(new URL('./live-pcm.js',import.meta.url),'utf-8');
 for(const sampleRate of [44100,48000]){
  const messages=[];let Worklet;
  vm.runInNewContext(js,{sampleRate,AudioWorkletProcessor:class{port={postMessage:(x)=>messages.push(x)}},registerProcessor:(id,C)=>{Worklet=C}});
  const p=new Worklet();let remaining=sampleRate/10;
  while(remaining>0){const n=Math.min(128,remaining);remaining-=n;p.process([[new Float32Array(n).fill(0.5)]]);}
  assert.equal(messages.length,1);assert.equal(messages[0].byteLength,3200);
  assert.equal(new Int16Array(messages[0])[0],16384);
  p.process([[new Float32Array(150)]]);p.port.onmessage({data:'flush'});
  assert.equal(messages.at(-1),'flushed');assert.ok(messages[1].byteLength>0&&messages[1].byteLength<3200);
 }
});
