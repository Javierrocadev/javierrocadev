import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('neither homepage imports or renders MyTecnologies', () => {
  for (const path of ['../src/pages/index.astro', '../src/pages/en/index.astro']) {
    const page = read(path);
    assert.doesNotMatch(page, /import\s+MyTecnologies\b/);
    assert.doesNotMatch(page, /<MyTecnologies\b/);
  }
});

test('both about me pages render MyTecnologies once after CreativeProcess and before Footer', () => {
  const pages = [
    { path: '../src/pages/aboutme.astro', lang: 'es' },
    { path: '../src/pages/en/aboutme.astro', lang: 'en' },
  ];

  for (const { path, lang } of pages) {
    const page = read(path);
    const matches = page.match(/<MyTecnologies\b/g) ?? [];
    assert.equal(matches.length, 1);

    const langPattern = new RegExp(`<MyTecnologies\\s+lang=["']${lang}["']\\s*/>`);
    assert.match(page, langPattern);

    const creativeProcessIndex = page.indexOf('<CreativeProcess');
    const techIndex = page.indexOf('<MyTecnologies');
    const footerIndex = page.indexOf('<Footer');
    assert.ok(
      creativeProcessIndex !== -1 &&
        techIndex !== -1 &&
        footerIndex !== -1 &&
        creativeProcessIndex < techIndex &&
        techIndex < footerIndex
    );
  }
});
