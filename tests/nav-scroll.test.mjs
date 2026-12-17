import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('Nav.astro toggles is-scrolled on .menu-bar across page loads and swaps', () => {
  const nav = read('../src/components/Sections/Nav.astro');

  assert.match(nav, /const\s+SCROLL_THRESHOLD\s*=\s*10\s*;/);
  assert.match(nav, /document\.querySelector(?:<[^>]+>)?\(["']nav \.menu-bar["']\)/);
  assert.match(nav, /menuBar\.classList\.toggle\(["']is-scrolled["'],\s*window\.scrollY\s*>\s*SCROLL_THRESHOLD\)/);
  assert.match(
    nav,
    /window\.addEventListener\(\s*["']scroll["'],\s*syncNavScroll,\s*\{[\s\S]*?passive:\s*true[\s\S]*?signal:\s*controller\.signal[\s\S]*?\}\s*\)/,
  );
  assert.match(nav, /document\.addEventListener\(["']astro:page-load["'],\s*initializeNavScroll\)/);
  assert.match(
    nav,
    /document\.addEventListener\(["']astro:before-swap["'],[\s\S]*?cleanupNavScroll\(\)/,
  );
});

test('global.css styles .menu-bar contraction, frosted background, overlay suppression, and reduced motion', () => {
  const css = read('../src/styles/global.css');

  const menuBarMatch = css.match(/\.menu-bar\s*\{([\s\S]*?)\n\}/);
  assert.ok(menuBarMatch, 'Expected .menu-bar base CSS rule');
  const menuBarRule = menuBarMatch[1];
  assert.match(menuBarRule, /left:\s*50%\s*;/);
  assert.match(menuBarRule, /transform:\s*translateX\(-50%\)\s*;/);
  assert.match(menuBarRule, /transition:/);

  const scrolledMatch = css.match(/\.menu-bar\.is-scrolled\s*\{([\s\S]*?)\n\}/);
  assert.ok(scrolledMatch, 'Expected .menu-bar.is-scrolled CSS rule');
  const scrolledRule = scrolledMatch[1];
  assert.match(scrolledRule, /top:\s*0\.75rem\s*;/);
  assert.match(scrolledRule, /width:\s*calc\(100%\s*-\s*1\.5rem\)\s*;/);
  assert.match(scrolledRule, /padding:\s*0\.625rem\s+0\.625rem\s+0\.625rem\s+1\.25rem\s*;/);
  assert.match(scrolledRule, /border-radius:\s*9999px\s*;/);
  assert.match(scrolledRule, /background-color:/);
  assert.match(scrolledRule, /backdrop-filter:/);
  assert.match(scrolledRule, /border-color:/);
  assert.match(scrolledRule, /box-shadow:/);

  assert.match(
    css,
    /nav:has\(\.menu-overlay\.is-open\)\s+\.menu-bar\.is-scrolled\s*\{[\s\S]*?background-color:\s*transparent\s*;[\s\S]*?backdrop-filter:\s*none\s*;/,
  );

  assert.match(css, /@media\s*\(min-width:\s*1024px\)\s*\{[\s\S]*?\.menu-bar\.is-scrolled\s*\{/);
  assert.match(css, /@media\s*\(min-width:\s*1280px\)\s*\{[\s\S]*?\.menu-bar\.is-scrolled\s*\{[\s\S]*?width:\s*82%\s*;/);
  assert.match(css, /@media\s*\(min-width:\s*1536px\)\s*\{[\s\S]*?\.menu-bar\.is-scrolled\s*\{[\s\S]*?width:\s*74%\s*;/);
  assert.match(css, /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{[\s\S]*?\.menu-bar\s*\{\s*transition:\s*none\s*;\s*\}/);
});
