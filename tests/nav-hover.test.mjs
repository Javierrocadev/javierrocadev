import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

const NAV_PATHS = ['/', '/projects', '/playground', '/aboutme'];

test('desktop nav links always keep center-out hover underline and hover color across persisted transitions', () => {
  const nav = read('../src/components/Sections/Nav.astro');

  assert.match(
    nav,
    /const\s+currentPath\s*=\s*Astro\.url\.pathname\.replace\(\/\^\\\/en\(\?=\\\/\|\$\)\/,\s*""\)\.replace\(\/\\\/\+\$\/,\s*""\)\s*\|\|\s*"\/"/,
  );

  for (const path of NAV_PATHS) {
    const escapedPath = path.replace(/\//g, '\\/');
    const blockMatch = nav.match(
      new RegExp(`<a\\s+[^>]*data-page-path="${escapedPath}"[^>]*>[\\s\\S]*?<\\/a>`),
    );
    assert.ok(blockMatch, `Expected desktop nav link for ${path}`);
    const block = blockMatch[0];

    const anchorClassMatch = block.match(/<a\b[^>]*class=\{`([^`]*)`\}/);
    assert.ok(anchorClassMatch, `Expected dynamic class template on <a> for ${path}`);
    const anchorTemplate = anchorClassMatch[1];
    const [anchorStatic, anchorTernary = ''] = anchorTemplate.split('${');
    assert.match(anchorStatic, /(?:^|\s)hover:text-primary(?:\s|$)/);
    assert.doesNotMatch(anchorTernary, /(?:^|\s)hover:text-primary(?:\s|$)/);

    const spanClassMatch = block.match(/<span\b[^>]*class=\{`([^`]*)`\}/);
    assert.ok(spanClassMatch, `Expected dynamic class template on underline <span> for ${path}`);
    const spanTemplate = spanClassMatch[1];
    const [spanStatic, spanTernary = ''] = spanTemplate.split('${');
    assert.match(spanStatic, /(?:^|\s)left-1\/2(?:\s|$)/);
    assert.match(spanStatic, /(?:^|\s)-translate-x-1\/2(?:\s|$)/);
    assert.match(spanStatic, /(?:^|\s)group-hover:w-full(?:\s|$)/);
    assert.doesNotMatch(spanTernary, /(?:^|\s)group-hover:w-full(?:\s|$)/);
    assert.match(spanTernary, /'w-full'\s*:\s*'w-0'/);
  }
});

test('updateActiveNavigation only toggles active indicator classes without stripping hover classes', () => {
  const nav = read('../src/components/Sections/Nav.astro');
  const scriptMatch = nav.match(/function\s+updateActiveNavigation\(\)\s*\{[\s\S]*?(?=\r?\n\s*updateActiveNavigation\(\);)/);
  assert.ok(scriptMatch, 'Expected updateActiveNavigation function in Nav.astro');
  const scriptBody = scriptMatch[0];

  assert.match(scriptBody, /link\.classList\.toggle\("text-primary",\s*active\)/);
  assert.match(scriptBody, /link\.classList\.toggle\("text-ink-secondary",\s*!active\)/);
  assert.match(scriptBody, /indicator\.classList\.toggle\("w-full",\s*active\)/);
  assert.match(scriptBody, /indicator\.classList\.toggle\("w-0",\s*!active\)/);
  assert.doesNotMatch(scriptBody, /group-hover:w-full/);
  assert.doesNotMatch(scriptBody, /hover:text-primary/);
});
