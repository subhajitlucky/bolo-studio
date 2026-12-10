// Compare only visible numeric tokens. This does not verify the translation
// or transcribe spelled-out numbers. Preserve offsets in the original script.
const nd=String.raw`\p{Decimal_Number}`;
const clock=String.raw`${nd}{1,2}:${nd}{2}(?:[ \t]*[ap]\.?m\.?(?!\p{L}))?`;
const number=String.raw`${nd}+(?:,${nd}{2,3})*(?:\.${nd}+)?`;
const currency=String.raw`(?:₹|(?<!\p{L})(?:INR|Rs\.?|रु\.?|ರೂ\.?|ଟଙ୍କା))`;
const place=String.raw`(?<!\p{L})(?:platform|stand|ପ୍ଲାଟଫର୍ମ|ଷ୍ଟାଣ୍ଡ|ಪ್ಲಾಟ್‌?ಫಾರ್ಮ್|ಸ್ಟ್ಯಾಂಡ್|प्लेटफ़ॉर्म|स्टैंड)`;
const tokens=new RegExp(String.raw`(?<!\p{Decimal_Number})(?<clock>${clock})|(?<rupee>${currency}[ \t]*${number}|${number}[ \t]*(?:₹|INR\b|rupees\b|रुपये|ರೂಪಾಯಿ|ଟଙ୍କା))|(?<place>${place}[ \t]*#?[ \t]*${nd}+)|(?<number>${number})`,'giu');
const latinize=s=>s.replace(/\p{Decimal_Number}/gu,c=>{
  let first=c.codePointAt(0);
  const point=first;
  while(first>0&&/^\p{Decimal_Number}$/u.test(String.fromCodePoint(first-1)))first--;
  return String((point-first)%10);
});
const numericKey=s=>{
  const normalized=latinize(s).replaceAll(',','').match(/[0-9]+(?:\.[0-9]+)?/)?.[0];
  const [a,b='']=(normalized??'').split('.');
  const fraction=b.replace(/0+$/,'');
  return a.replace(/^0+(?=\d)/,'')+(fraction?'.'+fraction:'');
};
export function scanDetails(text){
  const out=[];
  for(const m of text.matchAll(tokens)){
    let {clock,rupee,place}=m.groups;
    let kind='number',value=numericKey(m[0]);
    if(clock){
      kind='time';
      const parts=latinize(clock).match(/^(\d+):(\d+)(?:[ \t]*([ap]))?/i);
      value=String(Number(parts[1]))+':'+parts[2]+(parts[3]?.toLowerCase()??'');
      if(+parts[1]>23||+parts[2]>59||(parts[3]&&(+parts[1]<1||+parts[1]>12)))kind='unparsed';
    } else if(rupee)kind='rupees';
    else if(place)kind=/^(?:platform|ପ୍ଲାଟଫର୍ମ|ಪ್ಲಾಟ್‌?ಫಾರ್ಮ್|प्लेटफ़ॉर्म)/iu.test(place)?'platform':'stand';
    out.push({text:m[0],start:m.index,end:m.index+m[0].length,kind,value});
  }
  return out;
}
export function compareDetails(original,translation){
  const source=scanDetails(original), translated=scanDetails(translation);
  const available=translated.map((token,index)=>({token,index}));
  const unmatchedSource=[];
  for(const a of source){
    const i=available.findIndex(({token:b})=>a.kind!=='unparsed'&&a.kind===b.kind&&a.value===b.value);
    if(i<0)unmatchedSource.push(a);
    else available.splice(i,1);
  }
  const unmatchedTranslation=available.map(x=>x.token);
  const state=!source.length&&!translated.length?'none':unmatchedSource.length||unmatchedTranslation.length?'review':'same';
  return {state,source,translated,unmatchedSource,unmatchedTranslation};
}
