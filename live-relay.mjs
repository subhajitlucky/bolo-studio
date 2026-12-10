import WebSocket, {WebSocketServer} from 'ws';
export const textLanguages=new Set('en hi od bn ta te kn ml mr gu pa as ur ne kok ks sd sa sat mni brx mai doi'.split(' ').map(x=>x+'-IN'));
export function installLive(server,{key,connect=(url,options)=>new WebSocket(url,options)}){
  const relay=new WebSocketServer({noServer:true,maxPayload:17000,perMessageDeflate:false});
  let inUse=false;
  server.on('upgrade',(req,socket,head)=>{
    const host=req.headers.host??'';
    const reject=(code,msg)=>socket.end('HTTP/1.1 '+code+' '+msg+'\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    if(!/^(127\.0\.0\.1|localhost)(:\d+)?$/.test(host)||!req.headers.origin||req.headers.origin!=='http://'+host)return reject(403,'Forbidden');
    const path=new URL(req.url,'http://'+host);
    if(path.pathname!=='/api/live')return reject(404,'Not Found');
    const language=path.searchParams.get('from');
    if(!textLanguages.has(language))return reject(400,'Bad Request');
    if(!key||inUse)return reject(503,'Unavailable');
    relay.handleUpgrade(req,socket,head,browser=>{
      inUse=true;
      const url=new URL('wss://api.sarvam.ai/speech-to-text-realtime/ws');
      url.search=new URLSearchParams({language_code:language==='od-IN'?'or-IN':language,model:'saaras:v4',stream_type:path.searchParams.get('fast')==='1'?'fast':'balanced',endpointing:'manual',encoding:'linear16',sample_rate:'16000',mode:'transcribe'});
      const upstream=connect(url,{headers:{'api-subscription-key':key},handshakeTimeout:8000,maxPayload:65536,perMessageDeflate:false});
      let ready=false,ending=false,clean=false,bytes=0;
      const send=msg=>{if(browser.readyState===1)browser.send(JSON.stringify(msg));};
      const timer=setTimeout(()=>finish('The turn timed out. Please try a shorter turn.'),48000);
      function finish(error){
        if(clean)return;clean=true;inUse=false;clearTimeout(timer);
        if(error)send({event:'error',text:error});
        if(browser.readyState<=1)browser.close(1000);
        if(upstream.readyState<=1)upstream.close(1000);
      }
      browser.on('error',()=>finish());browser.on('close',()=>finish());
      upstream.on('error',()=>finish('Could not connect to Sarvam. Check your key, credits, and internet connection.'));
      upstream.on('close',()=>finish('The speech connection closed before finishing.'));
      upstream.on('message',data=>{
        let m;try{m=JSON.parse(data);}catch{return;}
        if(m.event==='session.begin'&&!ready){ready=true;upstream.send(JSON.stringify({event:'speech_start'}));send({event:'ready'});}
        else if(m.event==='transcript.partial'&&typeof m.text==='string')send({event:'partial',text:m.text.slice(0,1800)});
        else if(m.event==='transcript.final'&&typeof m.text==='string'){send({event:'final',text:m.text.slice(0,1800)});finish();}
        else if(m.event==='error'&&m.is_fatal!==false)finish('Sarvam could not transcribe this turn. Check the key and try again.');
      });
      browser.on('message',(data,binary)=>{
        if(clean||!ready||ending||upstream.readyState!==1)return;
        if(!binary&&data.toString()==='stop'){
          ending=true;
          if(!bytes)return finish('No audio was received. Tap Talk and wait for the listening prompt.');
          upstream.send(JSON.stringify({event:'speech_end'}));return;
        }
        if(!binary||data.length%2||data.length>6400||upstream.bufferedAmount>262144)return finish('Audio was interrupted. Please try again.');
        bytes+=data.length;
        if(bytes>16_000*2*31)return finish('That turn was too long. Please use shorter phrases.');
        upstream.send(JSON.stringify({event:'audio_input',audio:data.toString('base64')}));
      });
    });
  });
  return server;
}
