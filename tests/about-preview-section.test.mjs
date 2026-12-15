import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { translations } from '../src/i18n/translations.ts';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('both homepages render AboutPreview once immediately before Footer', () => {
  const pages = [
    { path: '../src/pages/index.astro', lang: 'es' },
    { path: '../src/pages/en/index.astro', lang: 'en' },
  ];

  for (const { path, lang } of pages) {
    const page = read(path);
    const aboutMatches = page.match(/<AboutPreview\b/g) ?? [];
    assert.equal(aboutMatches.length, 1);

    const langPattern = new RegExp(`<AboutPreview\\s+lang=["']${lang}["']\\s*/>`);
    assert.match(page, langPattern);

    const aboutIndex = page.indexOf('<AboutPreview');
    const footerIndex = page.indexOf('<Footer');
    assert.ok(aboutIndex !== -1 && footerIndex !== -1 && aboutIndex < footerIndex);
  }
});

test('AboutPreview uses the two-column layout, stack list, and pill CTA without a section number', () => {
  const component = read('../src/components/Sections/AboutPreview.astro');

  assert.doesNotMatch(component, /\b04\b/);
  assert.match(component, /md:grid-cols-12/);
  assert.match(component, /md:col-span-7/);
  assert.match(component, /md:col-span-5\s+lg:col-start-9\s+lg:col-span-4/);

  const expectedLines = [
    'Tailwind - CSS - SCSS - Material UI / MUI - ShadCN',
    'Figma - React - Cypress',
    '.Net - SQL - Azure - AWS',
  ];
  for (const line of expectedLines) {
    assert.ok(component.includes(`"${line}"`), `Expected stackLines to include ${line}`);
  }
  assert.match(component, /space-y-1\.5/);
  assert.match(component, /stackLines\.map/);

  assert.match(component, /href=\{lang === "es" \? "\/aboutme" : "\/en\/aboutme"\}/);
  assert.match(component, /rounded-full\s+border\s+border-primary/);
  assert.match(component, /<svg\b[^]*?<path\s+d="M5 12h14m-6-6 6 6-6 6"/);
});

test('translations define homeAbout keys in both es and en', () => {
  for (const locale of ['es', 'en']) {
    for (const key of ['homeAbout.title', 'homeAbout.bio', 'homeAbout.cta']) {
      assert.equal(typeof translations[locale][key], 'string');
      assert.ok(translations[locale][key].trim().length > 0, `Missing ${locale}.${key}`);
    }
  }
  assert.equal(translations.es['homeAbout.cta'], 'Ver más');
  assert.equal(translations.en['homeAbout.cta'], 'See more');
});
