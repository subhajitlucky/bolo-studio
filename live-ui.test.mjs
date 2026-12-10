import {test} from 'node:test';
import assert from 'node:assert/strict';
import {makeServer} from './server.mjs';

test('the interpreter serves its own responsive stylesheet and two named speaker controls', async () => {
  const server=makeServer({key:''});
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
  try {
    const base='http://127.0.0.1:'+server.address().port;
    const page=await (await fetch(base+'/live')).text();
    assert.match(page,/href="\/live\.css"/);
    for(const id of ['a','b','talkA','talkB','draft','history','demo','clear','autoplay','autoFinish','stopAudio']) assert.match(page,new RegExp('id="'+id+'"'));
    const script = await fetch(base+'/turn-end.mjs');
    assert.equal((await fetch(base+'/details.mjs')).status,200);
    assert.equal(script.status,200);
    assert.match(script.headers.get('content-type'),/^application\/javascript/);
    const css=await fetch(base+'/live.css');
    assert.equal(css.status,200);
    assert.match(css.headers.get('content-type'),/^text\/css/);
    assert.match(await css.text(),/prefers-reduced-motion/);
  } finally { await new Promise(resolve=>server.close(resolve)); }
});
