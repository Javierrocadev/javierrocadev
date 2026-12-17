import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shuffleItems } from '../src/scripts/shuffle-items.ts';

test('shuffles a copy without losing or duplicating items', () => {
  const original = ['a', 'b', 'c', 'd'];
  const shuffled = shuffleItems(original, () => 0);
  assert.deepEqual(shuffled, ['b', 'c', 'd', 'a']);
  assert.deepEqual(original, ['a', 'b', 'c', 'd']);
  assert.deepEqual(shuffleItems([], () => 0), []);
  assert.deepEqual(shuffleItems(['a'], () => 0), ['a']);
});
