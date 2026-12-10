import http from 'node:http';
import {installLive,textLanguages} from './live-relay.mjs';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';

const languages = new Set(['en-IN','hi-IN','od-IN','bn-IN','ta-IN','te-IN','kn-IN','ml-IN','mr-IN','gu-IN','pa-IN']);
const encodings = new Map([['audio/webm','webm'],['video/webm','webm'],['audio/mp4','m4a'],['video/mp4','mp4'],['audio/mpeg','mp3'],['audio/ogg','ogg'],['application/ogg','ogg'],['audio/x-m4a','m4a'],['audio/aac','aac'],['audio/wav','wav'],['audio/x-wav','wav'],['audio/flac','flac'],['audio/x-flac','flac']]);
const maxAudio = 8 * 1024 * 1024;
const fault = (status, message) => Object.assign(new Error(message), {status});
const reply = (res,status,obj) => {res.writeHead(status,{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}); res.end(JSON.stringify(obj));};
async function body(req,max) {
  if (Number(req.headers['content-length']) > max) throw fault(413,'File or text is too large.');
  const chunks=[]; let size=0;
  for await (const chunk of req) {size+=chunk.length;if(size>max) throw fault(413,'File or text is too large.');chunks.push(chunk);}
  return Buffer.concat(chunks);
}
function lang(value){if(!languages.has(value)) throw fault(400,'Choose a supported language.');return value;}
const endpoints = {'/api/transcribe':'speech-to-text','/api/translate':'translate','/api/speak':'text-to-speech'};

export function makeServer({key=process.env.SARVAM_API_KEY?.trim(),fetcher=fetch,liveConnect}={}) {
  const server=http.createServer(async(req,res)=>{
    try{
      const path = req.url;
      if(req.method==='GET' && ['/live.css','/live.mjs','/live-pcm.js','/turn-end.mjs','/details.mjs'].includes(path)){
        const js=await readFile(new URL('.'+path,import.meta.url));
        res.writeHead(200,{'content-type':path.endsWith('.css')?'text/css; charset=utf-8':'application/javascript; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'});return res.end(js);
      }
      if(req.method==='GET' && (path==='/'||path==='/live')) {
        const html = await readFile(new URL(path==='/'?'./index.html':'./live.html',import.meta.url));
        res.writeHead(200,{'content-type':'text/html; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff','x-frame-options':'DENY','permissions-policy':'microphone=(self)','content-security-policy':"default-src 'self'; script-src 'self' 'unsafe-inline'; connect-src 'self' ws://127.0.0.1:* ws://localhost:*; style-src 'self' 'unsafe-inline'; media-src 'self' blob: data:; frame-ancestors 'none'; form-action 'none'; base-uri 'none'"});return res.end(html);
      }
      if(req.method==='GET' && path==='/api/status') return reply(res,200,{voiceEnabled:!!key});
      if(req.method!=='POST'||!Object.hasOwn(endpoints,path)) return reply(res,404,{error:'Not found.'});
      const host = req.headers.host ?? '';
      if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host) || req.headers['sec-fetch-site']==='cross-site' || (req.headers.origin && req.headers.origin!=='http://'+host)) throw fault(403,'Open this app directly on localhost.');
      if(!key) throw fault(503,'Start the app with a Sarvam API key to use this feature.');
      const type=(req.headers['content-type']??'').split(';')[0];
      let payload, headers={'api-subscription-key':key};
      if(path==='/api/transcribe'){
        const extension=encodings.get(type);
        if(!extension) throw fault(415,'Use WAV, MP3, OGG, M4A, FLAC, or WebM audio.');
        const audio=await body(req,maxAudio);
        if(!audio.length) throw fault(400,'Record or select an audio clip first.');
        payload=new FormData();
        payload.set('file',new Blob([audio],{type}),'clip.'+extension);
        payload.set('model','saaras:v4');payload.set('mode','transcribe');
        payload.set('language_code','unknown');
      }else{
        if(type!=='application/json') throw fault(415,'Expected JSON.');
        let data;try{data=JSON.parse(await body(req,24000));}catch(e){if(e.status) throw e;throw fault(400,'Invalid JSON.');}
        const text=typeof data?.text==='string'?data.text.trim():'';
        if(!text||text.length>1800)throw fault(400,'Enter 1–1,800 characters.');
        const language=path==='/api/translate'&&textLanguages.has(data.language)?data.language:lang(data.language);
        payload=JSON.stringify(path==='/api/translate'?{model:'sarvam-translate:v1',input:text,source_language_code:textLanguages.has(data.source)?data.source:'auto',target_language_code:language}:{model:'bulbul:v3',text,language_code:language,speaker:'shubh',output_audio_codec:'wav'});
        headers['content-type']='application/json';
      }
      const upstream=await fetcher('https://api.sarvam.ai/'+endpoints[path],{method:'POST',body:payload,headers,redirect:'error',signal:AbortSignal.timeout(25000)});
      if(!upstream.ok){
        if([401,403].includes(upstream.status)) throw fault(502,'Sarvam did not accept the API key or its permissions.');
        if(upstream.status===429) throw fault(429,'Sarvam rate limit reached. Try again shortly.');
        if(upstream.status===402) throw fault(502,'Check your Sarvam credits or billing.');
        if(upstream.status===400||upstream.status===422) throw fault(422,'Sarvam could not process this input. Try a shorter clip or different text.');
        throw fault(502,'Sarvam is not available right now.');
      }
      const data=await upstream.json();
      const result=path==='/api/transcribe'?{text:data.transcript,language:data.language_code}:path==='/api/translate'?{text:data.translated_text}:{wav:data.audios?.[0]};
      if(typeof(result.text??result.wav)!=='string'||!(result.text??result.wav).trim())throw fault(502,'Sarvam returned no usable result.');
      reply(res,200,result);
    }catch(e){if(!res.destroyed&&!res.headersSent)reply(res,e.status??502,{error:e.status?e.message:'The request could not finish. Try again.'});}
  });
  return installLive(server,{key,connect:liveConnect});
}
if(process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const port=Number(process.env.PORT||4173);
  makeServer().listen(port,'127.0.0.1',()=>console.log('Bolo Studio: http://127.0.0.1:'+port));
}
