import {compareDetails} from './details.mjs';
import {createTurnEnd} from './turn-end.mjs';
const el=id=>document.getElementById(id);
const languages=Object.fromEntries([
['od','ଓଡ଼ିଆ · Odia'],['hi','हिन्दी · Hindi'],['en','English'],['bn','বাংলা · Bengali'],['ta','தமிழ் · Tamil'],
['te','తెలుగు · Telugu'],['kn','ಕನ್ನಡ · Kannada'],['ml','മലയാളം · Malayalam'],['mr','मराठी · Marathi'],
['gu','ગુજરાતી · Gujarati'],['pa','ਪੰਜਾਬੀ · Punjabi'],['as','অসমীয়া · Assamese'],['ur','اردو · Urdu'],
['ne','नेपाली · Nepali'],['kok','कोंकणी · Konkani'],['ks','कॉशुर · Kashmiri'],['sd','سنڌي · Sindhi'],
['sa','संस्कृतम् · Sanskrit'],['sat','ᱥᱟᱱᱛᱟᱲᱤ · Santali'],['mni','ꯃꯤꯇꯩ · Manipuri'],['brx','बर’ · Bodo'],
['mai','मैथिली · Maithili'],['doi','डोगरी · Dogri']
].map(([id,name])=>[id+'-IN',name]));
const voice=new Set('od hi en bn ta te kn ml mr gu pa'.split(' ').map(x=>x+'-IN'));
for(const id of ['a','b']){for(const [code,label] of Object.entries(languages)){const o=new Option(label,code);el(id).append(o);}el(id).value=id==='a'?'od-IN':'hi-IN';}
let enabled=false,checked=false,turn=null,busy=false,playing=null,waitingVoice=null;
const status=s=>{el('status').textContent=s;};
function render(){
  for(const [id,button] of [['a','talkA'],['b','talkB']]){
    el(id).disabled=!!turn||busy;
    const current=turn?.id===id&&turn.listening&&!turn.stopped;
    const label=current?'Finish':turn?.id===id&&!turn.stopped?'Connecting…':'Tap to speak';
    el(button).querySelector('span').textContent=label;
    el(button).querySelector('use').setAttribute('href',current?'#i-stop':'#i-mic');
    const themselves=languages[el(id).value].split(' · ').at(-1);
    const target=el(id==='a'?'b':'a').value;
    el(button).setAttribute('aria-label',label+' in '+themselves);
    el(id==='a'?'hintA':'hintB').textContent='To '+languages[target].split(' · ').at(-1)+(voice.has(target)?' · text + voice':' · text only');
    el(button).dataset.stop=String(!!current);
    el(button).disabled=!enabled||busy||(!!turn&&!current);
  }
  const active=!!turn||busy;
  el('swap').disabled=active;
  el('autoFinish').disabled=active;
  el('stopAudio').hidden=!playing&&!waitingVoice;
  el('demo').disabled=active;
  el('clear').disabled=active||!el('history').childElementCount;
  el('draft').hidden=!turn?.listening;
  el('empty').hidden=!!el('history').childElementCount||!el('draft').hidden;
  const mode=turn?.listening&&!turn.stopped?'listening':!checked?'loading':enabled?'ready':'demo';
  el('connection').dataset.mode=mode;
  el('connectionLabel').textContent={listening:'Listening',loading:'Checking connection',ready:busy?'Translating':'Ready to speak',demo:'Sample mode'}[mode];
}
function line(tag,parent,value){const node=document.createElement(tag);node.textContent=value;parent.append(node);return node;}
async function post(route,text,language,source,signal){
  const res=await fetch('/api/'+route,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({text,language,source}),signal});
  const data=await res.json();if(!res.ok)throw new Error(data.error||'Request failed.');return data;
}
function highlight(node,text,items,unmatched){
  node.replaceChildren();let cursor=0;
  for(const item of items){
    node.append(document.createTextNode(text.slice(cursor,item.start)));
    const mark=line('mark',node,item.text);
    if(unmatched.includes(item))mark.className='number-review';
    cursor=item.end;
  }
  node.append(document.createTextNode(text.slice(cursor)));
}
function show(from,to,text,translation='',demo=''){
  const li=document.createElement('li'),card=document.createElement('article'),grid=document.createElement('div');
  grid.className='captions';li.append(card);card.append(grid);
  if(demo){const note=line('small',card,demo);note.className='sample-note';card.prepend(note);}
  for(const [code,value,role] of [[from,text,'Spoken'],[to,translation,'Translated']]){
    const col=document.createElement('div');grid.append(col);
    line('h3',col,role+' · '+languages[code].split(' · ').at(-1));
    line('p',col,value).lang=code.startsWith('od')?'or-IN':code;
  }
  const original=grid.firstChild.lastChild, translated=grid.lastChild.lastChild;
  function setTranslation(out){
    translated.textContent=out;
    const check=compareDetails(text,out);
    if(check.state==='none')return;
    highlight(original,text,check.source,check.unmatchedSource);
    highlight(translated,out,check.translated,check.unmatchedTranslation);
    const panel=document.createElement('div');panel.className='detail-check';panel.dataset.state=check.state;card.append(panel);
    const copy=document.createElement('div');panel.append(copy);
    const label=line('strong',copy,check.state==='review'?'Check the numbers':'Same numeric details');
    const hint=line('p',copy,check.state==='review'?'A number changed, was added, or is missing. Confirm it with the other person.':'The highlighted values match. This doesn’t verify the rest of the translation.');
    if(check.state==='review'){
      const btn=line('button',panel,'Mark checked');btn.type='button';btn.className='quiet';
      btn.onclick=()=>{
        const confirmed=panel.dataset.state==='checked';
        panel.dataset.state=confirmed?'review':'checked';
        label.textContent=confirmed?'Check the numbers':'Marked checked by you';
        hint.textContent=confirmed?'A number changed, was added, or is missing. Confirm it with the other person.':'The captions and their highlighted differences have not been changed.';
        btn.textContent=confirmed?'Mark checked':'Undo';
      };
    }
  }
  if(demo)setTranslation(translation);
  li.dataset.sample=String(!!demo);el('history').prepend(li);render();
  return {card,translated,setTranslation};
}
function haltVoice(){
  waitingVoice?.abort();waitingVoice=null;
  if(playing){const audio=playing;playing=null;audio.pause();audio.currentTime=0;}
  render();
}
function playVoice(audio,autostart){
  if(turn)return;
  if(playing&&playing!==audio)playing.pause();
  playing=audio;
  render();
  return audio.play().catch(()=>{
    if(playing===audio){playing=null;render();status(autostart?'Audio is ready. Tap Listen to play it.':'Use the Play button in the audio controls.');}
  });
}
async function speak(card,text,language,button,autostart){
  haltVoice();const guard=new AbortController();waitingVoice=guard;
  button.disabled=true;button.textContent='Preparing audio…';render();
  try{
    const data=await post('speak',text,language,undefined,guard.signal);
    if(guard.signal.aborted)return;
    let audio=card.querySelector('audio');
    if(!audio){audio=document.createElement('audio');audio.controls=true;card.append(audio);}
    audio.src='data:audio/wav;base64,'+data.wav;
    audio.onplay=()=>{if(turn){audio.pause();return;}if(playing&&playing!==audio)playing.pause();playing=audio;render();};
    audio.onended=audio.onpause=()=>{if(playing===audio&&audio.paused){playing=null;render();}};
    if(!turn)await playVoice(audio,autostart);
  }catch(e){if(!guard.signal.aborted)status('Audio unavailable. '+e.message);}
  finally{if(waitingVoice===guard)waitingVoice=null;button.textContent='Listen';button.disabled=false;render();}
}
async function finalize(t,text){
  busy=true;reset(t);el('partial').textContent='';render();status('Translating…');
  if(!text.trim()){status('No speech detected. Try again closer to the microphone.');busy=false;render();return;}
  const {card,translated,setTranslation}=show(t.from,t.to,text,'Translating…');
  try{
    const out=t.from===t.to?text:(await post('translate',text,t.to,t.from)).text;
    setTranslation(out); status('Ready for the other person.');
    if(voice.has(t.to)){
      const b=line('button',card,'Listen'); b.className='quiet listen'; b.onclick=()=>{const audio=card.querySelector('audio');if(audio&&!turn){audio.currentTime=0;void playVoice(audio,false);}else if(!turn)speak(card,out,t.to,b,false);};
      if(el('autoplay').checked)speak(card,out,t.to,b,true);
    }else line('small',card,'Captions only for this language.');
  }catch(e){translated.textContent='Translation failed. '+e.message; status('The original caption is still available.');}
  finally{busy=false;render();}
}
function stopMic(t){t.stream?.getTracks().forEach(x=>x.stop());if(t.ctx&&t.ctx.state!=='closed')void t.ctx.close().catch(()=>{});}
function reset(t){
  if(turn!==t)return;
  turn=null;clearTimeout(t.captureTimer);clearTimeout(t.connectTimer);clearTimeout(t.finishTimer);
  stopMic(t);if(t.socket?.readyState<=1)t.socket.close();render();
}
function fail(t,msg){if(turn!==t)return;reset(t);status(msg);}
function stop(t){
  if(turn!==t||t.stopped||!t.listening)return;t.stopped=true;clearTimeout(t.captureTimer);render();status('Finishing your caption…');
  t.work.port.postMessage('flush');
  t.finishTimer=setTimeout(()=>fail(t,'No final caption came back. Please try again.'),12000);
}
async function start(id){
  if(turn||busy||!enabled)return;
  if(!navigator.mediaDevices?.getUserMedia||!window.AudioContext||!window.AudioWorkletNode){status('Live microphone is not available in this browser. Try regular Chrome or Firefox on this device.');return;}
  haltVoice();
  const auto=el('autoFinish').checked;
  const t={id,from:el(id).value,to:el(id==='a'?'b':'a').value,gate:auto?createTurnEnd():null};
  turn=t;el('partial').textContent='';render();status('Allow microphone access.');
  try{
    t.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,channelCount:1}});
    if(turn!==t){stopMic(t);return;}
    t.ctx=new AudioContext();
    await t.ctx.resume();await t.ctx.audioWorklet.addModule('/live-pcm.js');
    if(turn!==t){stopMic(t);return;}
    const url=new URL('/api/live',location.href);url.protocol='ws:';url.searchParams.set('from',t.from);if(t.gate)url.searchParams.set('fast','1');
    t.socket=new WebSocket(url);
    t.connectTimer=setTimeout(()=>fail(t,'Could not start live captions. Please try again.'),12000);
    t.socket.onmessage=e=>{
      if(turn!==t)return;const m=JSON.parse(e.data);
      if(m.event==='ready'){
        clearTimeout(t.connectTimer); t.listening=true;
        const src=t.ctx.createMediaStreamSource(t.stream);
        t.work=new AudioWorkletNode(t.ctx,'bolo-pcm');
        const gain=t.ctx.createGain();gain.gain.value=0;
        t.work.port.onmessage=ev=>{
          if(turn!==t||t.socket.readyState!==1)return;
          if(ev.data==='flushed'){stopMic(t);t.socket.send('stop');}
          else if(t.socket.bufferedAmount>262144)fail(t,'Network too slow for live audio. Try again.');
          else {t.socket.send(ev.data);if(t.gate?.feed(ev.data))stop(t);}
        };
        src.connect(t.work);t.work.connect(gain).connect(t.ctx.destination);
        t.captureTimer=setTimeout(()=>stop(t),25000);
        el('partial').textContent='Speak now…';render();status(t.gate?'Pause to finish, or tap Finish anytime.':'Tap Finish when you’re done speaking.');
      }else if(m.event==='partial'){el('partial').textContent=m.text;if(m.text.trim())t.gate?.confirmSpeech();}
      else if(m.event==='final'){void finalize(t,m.text);}
      else if(m.event==='error'){fail(t,m.text);}
    };
    t.socket.onerror=()=>fail(t,'Live captions could not connect. Check the Sarvam key and your connection.');
    t.socket.onclose=()=>fail(t,'Connection closed before a final caption arrived. Try again.');
  }catch(e){fail(t,e.name==='NotAllowedError'?'Microphone permission was denied. Allow it and tap Talk again.':'Could not start the microphone. Check your device or try another browser.');}
}
for(const [id,button] of [['a','talkA'],['b','talkB']])el(button).onclick=()=>turn?.id===id?stop(turn):start(id);
function savePreferences(){
  try{localStorage.setItem('bolo.preferences',JSON.stringify({a:el('a').value,b:el('b').value,auto:el('autoFinish').checked,voice:el('autoplay').checked}));}catch{}
  render();
}
try{
  const saved=JSON.parse(localStorage.getItem('bolo.preferences'));
  if(saved){for(const id of ['a','b'])if(Object.hasOwn(languages,saved[id]))el(id).value=saved[id];if(typeof saved.auto==='boolean')el('autoFinish').checked=saved.auto;if(typeof saved.voice==='boolean')el('autoplay').checked=saved.voice;}
}catch{}
for(const id of ['a','b','autoFinish','autoplay'])el(id).onchange=savePreferences;
el('stopAudio').onclick=()=>{haltVoice();status('Audio stopped. Tap either side to speak.');};
el('swap').onclick=()=>{
  [el('a').value,el('b').value]=[el('b').value,el('a').value];
  savePreferences();
};
el('clear').onclick=()=>{haltVoice();el('history').replaceChildren();el('partial').textContent='';status('');render();};
el('demo').onclick=()=>{
  haltVoice();el('history').querySelectorAll('[data-sample=true]').forEach(node=>node.remove());
  show('kn-IN','od-IN','ಇಲ್ಲ, ಬಸ್ ೮:೩೦ಕ್ಕೆ ಸ್ಟ್ಯಾಂಡ್ ೩ರಿಂದ ಹೊರಡುತ್ತದೆ.','ନା, ବସ୍ ୮:୧୫ରେ ଷ୍ଟାଣ୍ଡ ୩ରୁ ଛାଡ଼ିବ।','02 · Practice: I’ve deliberately changed the translated time');
  show('od-IN','kn-IN','ବସ୍ ୮:୧୫ରେ ଷ୍ଟାଣ୍ଡ ୩ରୁ ଛାଡ଼ିବ କି?','ಬಸ್ ೮:೧೫ಕ್ಕೆ ಸ್ಟ್ಯಾಂಡ್ ೩ರಿಂದ ಹೊರಡುತ್ತದೆಯೇ?','01 · Practice: the numbers carry across');
  status('Odia ↔ Kannada sample. No microphone or Sarvam credits used.');
};
window.addEventListener('pagehide',()=>{haltVoice();if(turn)reset(turn);});
render();
fetch('/api/status').then(r=>r.json()).then(r=>{
  enabled=r.voiceEnabled;checked=true;
  el('notice').textContent=enabled?'Tap your side to start speaking.':'Add your Sarvam key to enable live speech.';
  render();
}).catch(()=>{checked=true;el('notice').textContent='Start the local Bolo Studio server to connect to Sarvam.';render();});
