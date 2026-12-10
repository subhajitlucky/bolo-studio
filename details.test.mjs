import test from 'node:test';
import assert from 'node:assert/strict';
import {scanDetails,compareDetails} from './details.mjs';

test('reads Odia and Kannada digits in times and stand numbers',()=>{
  const source='ବସ୍ ୮:୩୦ରେ ଷ୍ଟାଣ୍ଡ ୩ରୁ ଛାଡ଼ିବ।';
  const translated='ಬಸ್ ೮:೩೦ಕ್ಕೆ ಸ್ಟ್ಯಾಂಡ್ ೩ರಿಂದ ಹೊರಡುತ್ತದೆ.';
  const result=compareDetails(source,translated);
  assert.equal(result.state,'same');
  assert.deepEqual(result.source.map(x=>[x.text,x.kind]),[['୮:୩୦','time'],['ଷ୍ଟାଣ୍ଡ ୩','stand']]);
  assert.equal(source.slice(result.source[0].start,result.source[0].end),'୮:୩୦');
});
test('flags changed time, missing stand, and added price without silently correcting',()=>{
  const r=compareDetails('8:30 from stand 3','8:15, ticket ₹50');
  assert.equal(r.state,'review');
  assert.deepEqual(r.unmatchedSource.map(x=>x.text),['8:30','stand 3']);
  assert.deepEqual(r.unmatchedTranslation.map(x=>x.text),['8:15','₹50']);
});
test('compares rupee grouping and decimal formatting, ignoring detail reordering',()=>{
  assert.equal(compareDetails('Stand 03; ₹1,25,000.50','INR 125000.5; stand 3').state,'same');
  assert.equal(compareDetails('Platform 3','Stand 3').state,'review');
});
test('counts repeats, stays conservative on words, and detects injected digits',()=>{
  assert.equal(compareDetails('Bus 3, bus 3','Bus 3').state,'review');
  assert.equal(compareDetails('It leaves soon','ಹೊರಡುತ್ತದೆ').state,'none');
  assert.equal(compareDetails('It leaves soon','At 9:30').state,'review');
  assert.equal(scanDetails('८:१५ and ௮:௧௫').filter(x=>x.kind==='time').length,2);
});
test('does not claim agreement when AM/PM changed',()=>{
  assert.equal(compareDetails('8:30 AM','8:30 PM').state,'review');
  assert.equal(compareDetails('08:30 a.m.','8:30 AM').state,'same');
});
