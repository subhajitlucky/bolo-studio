// This gate never identifies a speaker. Let a real interim transcript arm it;
// then require a continuous, conservative PCM-level pause before sending Finish.
export function createTurnEnd({pauseMs=1100, quietRms=0.015}={}){
  const requiredSamples=Math.ceil(16*pauseMs);
  const limit=(quietRms*32768)**2;
  let confirmed=false,finished=false,silentSamples=0;
  return {
    confirmSpeech(){confirmed=true;},
    feed(buffer){
      if(!confirmed||finished)return false;
      const samples=new Int16Array(buffer);
      if(!samples.length)return false;
      let sum=0;
      for(const value of samples)sum+=value*value;
      silentSamples=sum/samples.length<=limit?silentSamples+samples.length:0;
      if(silentSamples<requiredSamples)return false;
      finished=true;
      return true;
    }
  };
}
