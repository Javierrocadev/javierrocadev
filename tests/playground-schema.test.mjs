import assert from 'node:assert/strict';
import {test} from 'node:test';
import playground from '../studio-myportfolio/schemaTypes/playgroundType.ts';
import family from '../studio-myportfolio/schemaTypes/playgroundFamilyType.ts';
import {readFileSync} from 'node:fs';

test('playground entries store media, separate code and an optional variant family', () => {
  assert.equal(playground.type, 'document');
  const field = name => playground.fields.find(item => item.name === name);
  for (const name of ['title', 'description']) assert.equal(field(name).type, 'object');
  assert.equal(field('image').type, 'image');
  assert.equal(field('video').type, 'file');
  for (const name of ['html', 'css', 'javascript']) assert.equal(field(name).type, 'text');
  assert.equal(field('family').type, 'reference');
  assert.deepEqual(field('family').to, [{type: 'playgroundFamily'}]);
  assert.equal(field('family').validation, undefined);
  assert.equal(field('categories'), undefined);
  assert.equal(family.type, 'document');
  const index = readFileSync(new URL('../studio-myportfolio/schemaTypes/index.ts', import.meta.url), 'utf8');
  assert.match(index, /\bplayground\b/);
  assert.match(index, /\bplaygroundFamily\b/);
});
