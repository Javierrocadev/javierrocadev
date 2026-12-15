import assert from 'node:assert/strict';
import {test} from 'node:test';
import schema from '../studio-myportfolio/schemaTypes/portfolioProjectsType.ts';

test('each portfolio project exposes an optional multiline HTML demo field', () => {
  const projects = schema.fields.find(field => field.name === 'projects');
  const fields = projects.of.find(member => member.name === 'portfolioProject').fields;
  const demos = fields.filter(field => field.name === 'demoHtml');
  assert.equal(demos.length, 1);
  assert.equal(demos[0].type, 'text');
  assert.equal(demos[0].title, 'Código HTML / Demo');
  assert.equal(demos[0].rows, 16);
  assert.equal(demos[0].description, 'HTML autocontenido (puede incluir <style> y <script>) para renderizar en la vista del proyecto.');
  assert.equal(demos[0].validation, undefined);
  assert.equal(fields.find(field => field.name === 'video').type, 'file');
  assert.equal(fields.find(field => field.name === 'description').type, 'object');
});
