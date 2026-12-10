class BoloPCM extends AudioWorkletProcessor {
  constructor(){
    super(); this.sum=0;this.count=0;this.phase=0;this.index=0;this.buffer=new Int16Array(1600);
    this.port.onmessage=e=>{if(e.data==='flush'){this.emit();this.port.postMessage('flushed');}};
  }
  emit(){if(!this.index)return;const bytes=this.buffer.slice(0,this.index).buffer;this.port.postMessage(bytes,[bytes]);this.index=0;}
  process(inputs){
    const samples=inputs[0]?.[0];if(!samples)return true;
    for(let i=0;i<samples.length;i++){
      this.sum+=samples[i];this.count++;this.phase+=16000;
      if(this.phase>=sampleRate){this.phase-=sampleRate;const n=Math.max(-1,Math.min(1,this.sum/this.count));this.buffer[this.index++]=Math.round(n*(n<0?32768:32767));this.sum=0;this.count=0;if(this.index===1600)this.emit();}
    }
    return true;
  }
}
registerProcessor('bolo-pcm',BoloPCM);
