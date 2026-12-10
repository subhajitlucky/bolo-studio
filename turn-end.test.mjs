import test from 'node:test';
import assert from 'node:assert/strict';
import {createTurnEnd} from './turn-end.mjs';

const frame=(amplitude,samples=1600)=>new Int16Array(samples).fill(amplitude).buffer;
const quiet=frame(32), speech=frame(3600), tooShort=frame(32,640);
function feed(gate,count,buffer){const results=[];for(let i=0;i<count;i++)results.push(gate.feed(buffer));return results;}

test('does not finish empty audio or background noise before a real caption',()=>{
  const gate=createTurnEnd();
  assert.ok(feed(gate,20,quiet).every(x=>!x));
  assert.ok(feed(gate,20,speech).every(x=>!x));
  assert.ok(feed(gate,20,quiet).every(x=>!x));
});
test('a mid-sentence pause does not finish; a full pause after speech does',()=>{
  const gate=createTurnEnd();
  gate.feed(speech);gate.confirmSpeech();
  assert.ok(feed(gate,8,quiet).every(x=>!x));
  gate.feed(speech);
  assert.ok(feed(gate,10,quiet).every(x=>!x));
  assert.equal(gate.feed(tooShort),false);
  assert.equal(gate.feed(quiet),true);
  assert.equal(gate.feed(quiet),false);
});
test('a late interim caption cannot immediately trigger on old silence',()=>{
  const gate=createTurnEnd();
  gate.feed(speech);feed(gate,20,quiet);gate.confirmSpeech();
  assert.ok(feed(gate,10,quiet).every(x=>!x));
  assert.equal(gate.feed(quiet),true);
});
test('sustained sound keeps the manual Finish fallback available',()=>{
  const gate=createTurnEnd();
  gate.confirmSpeech();
  assert.ok(feed(gate,30,frame(1000)).every(x=>!x));
});
