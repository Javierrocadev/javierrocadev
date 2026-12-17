import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createPlaygroundWave} from '../src/scripts/playground-wave.ts';

test('nine cards enter in their final cells, one every 90ms, without resizing the grid', t => {
  const calls = [];
  const cards = Array.from({length: 9}, (_, index) => ({
    hidden: index > 0,
    animate(frames, timing) {
      const animation = {cancel() {}};
      calls.push({index, frames, timing, animation});
      return animation;
    },
  }));
  const grid = {offsetHeight: 100, animate() { assert.fail('grid must not animate'); }};
  globalThis.window = {matchMedia: () => ({matches: false})};
  globalThis.getComputedStyle = () => ({opacity: '1', transform: 'none', gridTemplateColumns: '1fr 1fr 1fr'});
  t.after(() => { delete globalThis.window; delete globalThis.getComputedStyle; });
  const wave = createPlaygroundWave(grid, () => {
    assert.ok(cards.every(card => !card.hidden));
  });
  wave.transition(cards.map(element => ({element, visible: true})));
  assert.equal(calls.length, 1);
  grid.offsetHeight = 900;
  calls[0].animation.onfinish();
  assert.equal(calls.length, 10);
  calls.slice(1).forEach(({index, frames, timing}, i) => {
    assert.equal(index, i);
    assert.equal(timing.delay, i * 90);
    assert.equal(timing.duration, 600);
    assert.equal(timing.fill, 'backwards');
    assert.deepEqual(frames[0], {opacity: 0, transform: 'translateY(-16px) scale(.98)'});
    assert.equal(frames[1].opacity, 1);
  });
  wave.disconnect();
});
