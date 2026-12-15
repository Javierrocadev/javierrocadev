import assert from 'node:assert/strict';
import {test} from 'node:test';
import schema from '../studio-myportfolio/schemaTypes/trajectoryType.ts';

test('trajectory accepts an optional SVG file', () => {
  const logo = schema.fields.find(field => field.name === 'logo');
  assert.equal(logo?.type, 'file');
  assert.equal(logo.options.accept, 'image/svg+xml,.svg');
  assert.equal(logo.validation, undefined);
});
