import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import assert from 'node:assert/strict';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

test('both homepages use the professional journey as the only experience section', () => {
  for (const path of ['../src/pages/index.astro', '../src/pages/en/index.astro']) {
    const page = read(path);
    assert.equal((page.match(/<Trayectory\b/g) ?? []).length, 1);
    assert.doesNotMatch(page, /<SocialProof\b/);
  }
});

test('the journey resolves optional SVG logos and displays them within the title', () => {
  const component = read('../src/components/Sections/Trayectory.astro');
  assert.match(component, /"logoUrl": logo\.asset\[\s*->mimeType == "image\/svg\+xml"\s*\]->url|"logoUrl": select\(logo\.asset->mimeType == "image\/svg\+xml" => logo\.asset->url\)/);
  assert.match(component, /<summary\b[^]*?<img\b[^>]*alt=""[^]*?<\/summary>/);
});

test('trajectory SVGs have no white background class', () => {
  const component = read('../src/components/Sections/Trayectory.astro');
  const logo = component.match(/<img\b[^>]*src=\{item\.logoUrl\}[^>]*>/)?.[0];
  assert.ok(logo);
  assert.doesNotMatch(logo, /\bbg-white\b/);
});

test('journey disclosures open independently and keep dates in the summary', () => {
  const component = read('../src/components/Sections/Trayectory.astro');
  assert.doesNotMatch(component, /data-trajectory-filter|<details[^>]*\bname=/);
  assert.match(component, /<details\b[^>]*>\s*<summary\b[^]*?<time\b[^]*?"Ahora" : "Now"[^]*?<\/summary>\s*<p\b/);
  assert.match(component, /Certificaciones y estudios[^]*Experiencia y logros/);
});
