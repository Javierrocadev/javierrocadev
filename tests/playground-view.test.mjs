import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  buildPlaygroundSrcdoc,
  countCodeLines,
  extractPlaygroundFamilies,
  getAvailableCodeTabs,
  hasPlaygroundCode,
  normalizePlaygroundItems,
  sortFamilyVariants,
} from '../src/lib/playground-core.ts';
import { createPlaygroundViewer } from '../src/scripts/playground-viewer.ts';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

test('buildPlaygroundSrcdoc injects CSS and JS safely into full HTML documents', () => {
  const fullHtml = [
    '<!DOCTYPE html>',
    '<html lang="es">',
    '<head><title>Demo</title></head>',
    '<body><div id="app"></div></body>',
    '</html>',
  ].join('\n');

  const doc = buildPlaygroundSrcdoc({
    html: fullHtml,
    css: 'body::after { content: "$& $$ $\'"; } /* </style> */',
    javascript: 'const tpl = "$& $$ $\'"; console.log("</script>");',
  });

  assert.ok(doc);
  assert.equal((doc.match(/<!DOCTYPE html>/gi) ?? []).length, 1);
  assert.match(doc, /<style>\nbody::after \{ content: "\$& \$\$ \$'"; \} \/\* <\\\/style> \*\/\n<\/style>\n<\/head>/);
  assert.match(doc, /<script>\nconst tpl = "\$& \$\$ \$'"; console\.log\("<\\\/script>"\);\n<\/script>\n<\/body>/);
});

test('buildPlaygroundSrcdoc wraps fragments and returns null when all code fields are empty', () => {
  assert.equal(buildPlaygroundSrcdoc({ html: '  ', css: '', javascript: '\n' }), null);
  assert.equal(hasPlaygroundCode({ html: '  ', css: '', javascript: '' }), false);

  const fragmentDoc = buildPlaygroundSrcdoc({
    html: '<button class="btn">Click</button>',
    css: '.btn { color: red; }',
    javascript: '',
  }, 'en');

  assert.ok(fragmentDoc);
  assert.match(fragmentDoc, /^<!DOCTYPE html>\n<html lang="en">/);
  assert.match(fragmentDoc, /<style>\n\.btn \{ color: red; \}\n<\/style>/);
  assert.match(fragmentDoc, /<button class="btn">Click<\/button>/);
  assert.doesNotMatch(fragmentDoc, /<script>/);

  const cssOnlyDoc = buildPlaygroundSrcdoc({ css: 'body { background: #111; }' }, 'es');
  assert.ok(cssOnlyDoc);
  assert.match(cssOnlyDoc, /<html lang="es">/);
  assert.match(cssOnlyDoc, /body \{ background: #111; \}/);
});

test('getAvailableCodeTabs, countCodeLines, normalizePlaygroundItems, sortFamilyVariants and extractPlaygroundFamilies work consistently', () => {
  assert.deepEqual(
    getAvailableCodeTabs({ html: '<div></div>', css: '   ', javascript: 'init()' }),
    ['html', 'javascript'],
  );
  assert.equal(countCodeLines(''), 0);
  assert.equal(countCodeLines('   \n  '), 0);
  assert.equal(countCodeLines('a\r\nb\nc'), 3);

  const raw = [
    {
      _id: 'variant-no-img',
      _createdAt: '2026-12-15T01:00:00Z',
      title: { es: 'Esferas: lineal', en: 'Spheres: linear' },
      description: { es: 'Desc lineal ES', en: 'Linear desc EN' },
      image: null,
      video: 'https://cdn.example.com/linear.mp4',
      html: '<div>linear</div>',
      css: '',
      javascript: '',
      family: { _id: 'fam-1', title: 'Esferas orbitales' },
    },
    {
      _id: 'variant-main',
      _createdAt: '2026-12-15T01:00:00Z',
      title: { es: 'Esferas orbitales', en: 'Orbital spheres' },
      description: { es: 'Desc principal ES' },
      image: { url: 'https://cdn.example.com/main.png', width: 1600, height: 1600 },
      video: 'https://cdn.example.com/main.mp4',
      link: 'https://uiverse.io/Javierrocadev/angry-puma-14',
      html: '<div>main</div>',
      css: 'body{}',
      javascript: '',
      family: { _id: 'fam-1', title: 'Esferas orbitales' },
    },
    {
      _id: 'standalone',
      _createdAt: '2026-12-14T01:00:00Z',
      title: { en: 'Radial burst' },
      description: { en: 'Standalone EN' },
      image: { url: 'https://cdn.example.com/radial.png', alt: { en: 'Radial alt' } },
      video: null,
      link: '   ',
      html: '',
      css: '',
      javascript: '',
      family: null,
    },
  ];

  const itemsEs = normalizePlaygroundItems(raw, 'es');
  assert.deepEqual(itemsEs.map((item) => item.id), ['variant-main', 'variant-no-img', 'standalone']);
  assert.equal(itemsEs[0].title, 'Esferas orbitales');
  assert.equal(itemsEs[0].image?.alt, 'Esferas orbitales');
  assert.equal(itemsEs[0].link, 'https://uiverse.io/Javierrocadev/angry-puma-14');
  assert.equal(itemsEs[2].title, 'Radial burst');
  assert.equal(itemsEs[2].image?.alt, 'Radial alt');
  assert.equal(itemsEs[2].link, null);

  const itemsEn = normalizePlaygroundItems(raw, 'en');
  assert.equal(itemsEn[0].description, 'Desc principal ES');
  assert.equal(itemsEn[1].title, 'Spheres: linear');

  const sortedVariants = sortFamilyVariants([itemsEs[1], itemsEs[0]], 'es');
  assert.deepEqual(sortedVariants.map((v) => v.id), ['variant-main', 'variant-no-img']);

  const families = extractPlaygroundFamilies(itemsEs);
  assert.deepEqual(families, [{ id: 'fam-1', title: 'Esferas orbitales', count: 2 }]);
});

class FakeClassList {
  set = new Set();
  add(...names) { names.forEach((n) => this.set.add(n)); }
  remove(...names) { names.forEach((n) => this.set.delete(n)); }
  contains(name) { return this.set.has(name); }
  toggle(name, force) {
    if (force === undefined) {
      if (this.set.has(name)) { this.set.delete(name); return false; }
      this.set.add(name); return true;
    }
    if (force) this.set.add(name);
    else this.set.delete(name);
    return force;
  }
}

class FakeElement extends EventTarget {
  children = [];
  parentNode = null;
  attributes = new Map();
  dataset = new Proxy({}, {
    set: (target, prop, value) => {
      target[prop] = String(value);
      const attr = `data-${String(prop).replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;
      this.attributes.set(attr, String(value));
      return true;
    },
  });
  style = {
    cssText: '',
    overflow: '',
    setProperty(k, v) { this[k] = v; },
    removeProperty(k) { delete this[k]; },
  };
  classList = new FakeClassList();
  hidden = false;
  isConnected = true;
  focusCalls = 0;
  scrollTop = 10;
  scrollLeft = 10;
  _textContent = '';

  constructor(tagName = 'div') {
    super();
    this.tagName = tagName.toUpperCase();
  }

  get className() { return Array.from(this.classList.set).join(' '); }
  set className(val) {
    this.classList.set = new Set(String(val).split(/\s+/).filter(Boolean));
  }

  get firstChild() { return this.children[0] ?? null; }
  get textContent() { return this._textContent; }
  set textContent(val) { this._textContent = String(val ?? ''); }

  setAttribute(name, value) {
    const str = String(value);
    this.attributes.set(name, str);
    if (name.startsWith('data-')) {
      const camel = name.slice(5).replace(/-([a-z])/g, (_, ch) => ch.toUpperCase());
      this.dataset[camel] = str;
    }
  }
  getAttribute(name) { return this.attributes.get(name) ?? null; }
  removeAttribute(name) { this.attributes.delete(name); }

  appendChild(child) {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }
  append(...nodes) {
    for (const node of nodes) {
      if (typeof node !== 'string') this.appendChild(node);
    }
  }
  removeChild(child) {
    const idx = this.children.indexOf(child);
    if (idx !== -1) this.children.splice(idx, 1);
    child.parentNode = null;
    return child;
  }
  remove() {
    this.parentNode?.removeChild(this);
  }
  replaceChildren(...nodes) {
    this.children.forEach((c) => { c.parentNode = null; });
    this.children = [];
    for (const node of nodes) this.appendChild(node);
  }
  focus() { this.focusCalls++; }
  select() {}
  setSelectionRange() {}

  contains(other) {
    let cur = other;
    while (cur) {
      if (cur === this) return true;
      cur = cur.parentNode;
    }
    return false;
  }

  matches(selector) {
    const attrMatch = selector.match(/^\[([a-z0-9-]+)(?:="([^"]*)")?\]$/i);
    if (attrMatch) {
      const [, attr, expected] = attrMatch;
      const actual = this.getAttribute(attr);
      if (expected === undefined) return actual !== null;
      return actual === expected;
    }
    return this.tagName.toLowerCase() === selector.toLowerCase();
  }

  closest(selector) {
    let cur = this;
    while (cur) {
      if (cur.matches(selector)) return cur;
      cur = cur.parentNode;
    }
    return null;
  }

  querySelectorAll(selector) {
    const out = [];
    const walk = (node) => {
      for (const child of node.children) {
        if (child.matches(selector)) out.push(child);
        walk(child);
      }
    };
    walk(this);
    return out;
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] ?? null;
  }
}

class FakeVideo extends FakeElement {
  pauses = 0;
  loads = 0;
  constructor() { super('video'); }
  pause() { this.pauses++; }
  load() { this.loads++; }
}

class FakeDialog extends FakeElement {
  open = false;
  constructor() { super('dialog'); }
  showModal() { this.open = true; }
  close() {
    if (!this.open) return;
    this.open = false;
    this.dispatchEvent(new Event('close'));
  }
}

function createFakePlaygroundDom() {
  const root = new FakeElement('main');
  const filterAll = new FakeElement('button');
  filterAll.setAttribute('data-playground-filter', '');
  filterAll.setAttribute('aria-pressed', 'true');
  const filterFam = new FakeElement('button');
  filterFam.setAttribute('data-playground-filter', 'fam-a');
  filterFam.setAttribute('aria-pressed', 'false');
  root.append(filterAll, filterFam);

  const card1 = new FakeElement('article');
  card1.setAttribute('data-playground-card', 'item-1');
  card1.setAttribute('data-family-id', 'fam-a');
  const v1 = new FakeVideo();
  const open1 = new FakeElement('button');
  open1.setAttribute('data-playground-open', 'item-1');
  open1.setAttribute('data-open-mode', 'preview');
  card1.append(v1, open1);

  const card2 = new FakeElement('article');
  card2.setAttribute('data-playground-card', 'item-2');
  card2.setAttribute('data-family-id', '');
  const v2 = new FakeVideo();
  const open2 = new FakeElement('button');
  open2.setAttribute('data-playground-open', 'item-2');
  open2.setAttribute('data-open-mode', 'media');
  card2.append(v2, open2);

  const empty = new FakeElement('p');
  empty.setAttribute('data-playground-empty', '');
  root.append(card1, card2, empty);

  const dialog = new FakeDialog();
  dialog.setAttribute('data-playground-dialog', '');
  const title = new FakeElement('h2');
  title.setAttribute('data-dialog-title', '');
  const desc = new FakeElement('p');
  desc.setAttribute('data-dialog-description', '');

  const modeGroup = new FakeElement('div');
  modeGroup.setAttribute('data-dialog-mode-group', '');
  const btnPreview = new FakeElement('button');
  btnPreview.setAttribute('data-view-mode', 'preview');
  const btnSplit = new FakeElement('button');
  btnSplit.setAttribute('data-view-mode', 'split');
  const btnCode = new FakeElement('button');
  btnCode.setAttribute('data-view-mode', 'code');
  modeGroup.append(btnPreview, btnSplit, btnCode);

  const reloadBtn = new FakeElement('button');
  reloadBtn.setAttribute('data-dialog-reload', '');
  const closeBtn = new FakeElement('button');
  closeBtn.setAttribute('data-dialog-close', '');

  const variantsBar = new FakeElement('div');
  variantsBar.setAttribute('data-dialog-variants', '');
  const variantList = new FakeElement('div');
  variantList.setAttribute('data-dialog-variant-list', '');
  variantsBar.append(variantList);

  const workspace = new FakeElement('div');
  workspace.setAttribute('data-dialog-workspace', '');
  const previewPane = new FakeElement('section');
  previewPane.setAttribute('data-preview-pane', '');
  const previewHost = new FakeElement('div');
  previewHost.setAttribute('data-preview-host', '');
  const mediaFallback = new FakeElement('div');
  mediaFallback.setAttribute('data-media-fallback', '');
  previewPane.append(previewHost, mediaFallback);

  const codePane = new FakeElement('section');
  codePane.setAttribute('data-code-pane', '');
  const tabHtml = new FakeElement('button');
  tabHtml.setAttribute('data-code-tab', 'html');
  const tabCss = new FakeElement('button');
  tabCss.setAttribute('data-code-tab', 'css');
  const tabJs = new FakeElement('button');
  tabJs.setAttribute('data-code-tab', 'javascript');
  const copyCodeBtn = new FakeElement('button');
  copyCodeBtn.setAttribute('data-copy-code', '');
  copyCodeBtn.setAttribute('data-success', 'Copied');
  const copyBundleBtn = new FakeElement('button');
  copyBundleBtn.setAttribute('data-copy-bundle', '');
  copyBundleBtn.setAttribute('data-success', 'Copied');
  const copyStatus = new FakeElement('span');
  copyStatus.setAttribute('data-copy-status', '');
  const codeScroll = new FakeElement('div');
  codeScroll.setAttribute('data-code-scroll', '');
  const codeOutput = new FakeElement('code');
  codeOutput.setAttribute('data-code-output', '');
  codeScroll.append(codeOutput);
  codePane.append(tabHtml, tabCss, tabJs, copyCodeBtn, copyBundleBtn, copyStatus, codeScroll);

  workspace.append(previewPane, codePane);
  dialog.append(title, desc, modeGroup, reloadBtn, closeBtn, variantsBar, workspace);
  root.append(dialog);

  return {
    root,
    filterAll,
    filterFam,
    card1,
    card2,
    v1,
    v2,
    open1,
    open2,
    empty,
    dialog,
    title,
    btnCode,
    btnPreview,
    reloadBtn,
    closeBtn,
    variantsBar,
    variantList,
    workspace,
    previewHost,
    mediaFallback,
    codePane,
    tabCss,
    codeOutput,
  };
}

test('createPlaygroundViewer filters families, mounts sandboxed iframe without allow-same-origin, switches variants, and cleans up', (t) => {
  const dom = createFakePlaygroundDom();
  const docEl = new FakeElement('html');
  const fakeDocument = {
    documentElement: docEl,
    body: new FakeElement('body'),
    createElement(tag) {
      if (tag.toLowerCase() === 'video') return new FakeVideo();
      return new FakeElement(tag);
    },
  };
  const desktopQuery = new EventTarget();
  desktopQuery.matches = true;
  const fakeWindow = {
    matchMedia: () => desktopQuery,
    location: { href: 'https://example.com/playground' },
    history: {
      state: null,
      replaceState(_s, _t, url) { this.lastUrl = url; },
      lastUrl: '',
    },
  };

  const originals = new Map(
    ['document', 'window'].map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)]),
  );
  Object.assign(globalThis, { document: fakeDocument, window: fakeWindow });

  let videoRefreshCalls = 0;
  let mediaResetCalls = 0;
  const items = [
    {
      id: 'item-1',
      title: 'Orbital A',
      description: 'First',
      image: { src: 'https://cdn.example.com/a.png', alt: 'A' },
      video: 'https://cdn.example.com/a.mp4',
      html: '<div>A</div>',
      css: '.a { color: red; }',
      javascript: '',
      family: { id: 'fam-a', title: 'Orbital' },
    },
    {
      id: 'item-1b',
      title: 'Orbital B',
      description: 'Variant B',
      image: null,
      video: null,
      html: '<div>B</div>',
      css: '.b { color: blue; }',
      javascript: 'console.log("B");',
      family: { id: 'fam-a', title: 'Orbital' },
    },
    {
      id: 'item-2',
      title: 'Media Only',
      description: 'Video item',
      image: null,
      video: 'https://cdn.example.com/only.mp4',
      html: '',
      css: '',
      javascript: '',
      family: null,
    },
  ];

  const viewer = createPlaygroundViewer({
    root: dom.root,
    items,
    lang: 'en',
    buildSrcdoc: buildPlaygroundSrcdoc,
    sortVariants: sortFamilyVariants,
    videos: { refresh() { videoRefreshCalls++; } },
    mediaFollow: { reset() { mediaResetCalls++; } },
  });

  t.after(() => {
    viewer.disconnect();
    for (const [key, desc] of originals) {
      if (desc) Object.defineProperty(globalThis, key, desc);
      else delete globalThis[key];
    }
  });

  assert.equal(videoRefreshCalls, 1);

  // Filter to family 'fam-a'
  dom.filterFam.dispatchEvent(new Event('click'));
  assert.equal(dom.card1.hidden, false);
  assert.equal(dom.card2.hidden, true);
  assert.equal(dom.v2.pauses, 1);
  assert.equal(dom.filterFam.getAttribute('aria-pressed'), 'true');
  assert.equal(dom.filterAll.getAttribute('aria-pressed'), 'false');
  assert.equal(mediaResetCalls, 2);
  assert.equal(videoRefreshCalls, 2);

  // Toggle family filter back to All
  dom.filterFam.dispatchEvent(new Event('click'));
  assert.equal(dom.card2.hidden, false);
  assert.equal(dom.filterAll.getAttribute('aria-pressed'), 'true');

  const transitions = [];
  const animated = createPlaygroundViewer({
    root: dom.root, items, lang: 'en', buildSrcdoc: buildPlaygroundSrcdoc,
    transitionCards: (targets) => transitions.push(targets),
  });
  assert.equal(transitions.length, 0);
  animated.applyFamilyFilter('fam-a');
  assert.equal(transitions.length, 1);
  assert.equal(transitions[0].find(({element}) => element === dom.card2).visible, false);
  assert.equal(dom.card2.hidden, false);
  animated.disconnect();
  viewer.applyFamilyFilter(null);

  // Open code-backed item via click delegation
  const openEvent = new Event('click', { bubbles: true });
  Object.defineProperty(openEvent, 'target', { value: dom.open1 });
  dom.root.dispatchEvent(openEvent);

  assert.equal(dom.dialog.open, true);
  assert.equal(docEl.style.overflow, 'hidden');
  assert.equal(dom.title.textContent, 'Orbital A');
  assert.equal(dom.variantsBar.hidden, false);
  assert.equal(dom.variantList.children.length, 2);

  const iframe = dom.previewHost.querySelector('iframe');
  assert.ok(iframe);
  assert.equal(iframe.getAttribute('sandbox'), 'allow-scripts allow-downloads');
  assert.doesNotMatch(iframe.getAttribute('sandbox') || '', /allow-same-origin/);
  assert.match(iframe.srcdoc, /<div>A<\/div>/);

  // Switch variant to item-1b
  const secondVariantBtn = dom.variantList.children[1];
  const variantClick = new Event('click', { bubbles: true });
  Object.defineProperty(variantClick, 'target', { value: secondVariantBtn });
  dom.variantList.dispatchEvent(variantClick);

  assert.equal(dom.title.textContent, 'Orbital B');
  const nextIframe = dom.previewHost.querySelector('iframe');
  assert.ok(nextIframe);
  assert.notEqual(nextIframe, iframe);
  assert.match(nextIframe.srcdoc, /<div>B<\/div>/);

  // Switch to code-only mode unmounts iframe to save WebGL contexts
  dom.btnCode.dispatchEvent(new Event('click'));
  assert.equal(dom.workspace.getAttribute('data-mode'), 'code');
  assert.equal(dom.previewHost.querySelector('iframe'), null);
  assert.equal(dom.codePane.hidden, false);

  // Switch CSS tab updates output
  dom.tabCss.dispatchEvent(new Event('click'));
  assert.equal(dom.codeOutput.textContent, '.b { color: blue; }');

  // Switch back to preview remounts iframe, reload replaces it
  dom.btnPreview.dispatchEvent(new Event('click'));
  const remounted = dom.previewHost.querySelector('iframe');
  assert.ok(remounted);
  dom.reloadBtn.dispatchEvent(new Event('click'));
  const reloaded = dom.previewHost.querySelector('iframe');
  assert.ok(reloaded);
  assert.notEqual(reloaded, remounted);

  // Close restores scroll, unmounts iframe, refreshes gallery videos, restores focus
  dom.closeBtn.dispatchEvent(new Event('click'));
  assert.equal(dom.dialog.open, false);
  assert.equal(dom.previewHost.querySelector('iframe'), null);
  assert.equal(docEl.style.overflow, '');
  assert.equal(dom.open1.focusCalls, 1);
  assert.equal(videoRefreshCalls, 4);

  // Open media-only item renders fallback video without iframe
  const openMedia = new Event('click', { bubbles: true });
  Object.defineProperty(openMedia, 'target', { value: dom.open2 });
  dom.root.dispatchEvent(openMedia);
  assert.equal(dom.dialog.open, true);
  assert.equal(dom.workspace.getAttribute('data-mode'), 'media');
  assert.equal(dom.previewHost.querySelector('iframe'), null);
  assert.equal(dom.mediaFallback.hidden, false);
  assert.ok(dom.mediaFallback.querySelector('video'));
});

test('playground pages, nav links, and component structural contracts are in place', () => {
  const esPage = read('../src/pages/playground.astro');
  const enPage = read('../src/pages/en/playground.astro');
  const nav = read('../src/components/Sections/Nav.astro');
  const translations = read('../src/i18n/translations.ts');
  const component = read('../src/components/Sections/PlaygroundList.astro');

  assert.match(esPage, /<Layout\b[^>]*>[\s\S]*<PlaygroundList\s+lang="es"\s*\/>[\s\S]*<Footer\s+lang="es"\s*\/>[\s\S]*<\/Layout>/);
  assert.match(enPage, /<Layout\b[^>]*>[\s\S]*<PlaygroundList\s+lang="en"\s*\/>[\s\S]*<Footer\s+lang="en"\s*\/>[\s\S]*<\/Layout>/);

  assert.match(translations, /"nav\.playground":\s*"Playground"/);
  assert.match(nav, /data-page-path="\/playground"/);
  assert.match(nav, /'\/playground'\s*:\s*'\/en\/playground'/);
  assert.match(nav, /"\/playground"\s*:\s*"\/en\/playground"/);

  const video = component.match(/<video\b[\s\S]*?\/>/)?.[0];
  assert.ok(video);
  assert.match(video, /data-src=/);
  assert.doesNotMatch(video, /\s(?:src=|autoplay\b)/);
  assert.match(video, /preload="none"/);
  assert.match(video, /width="1280"/);
  assert.match(video, /height="720"/);
  assert.match(video, /muted/);
  assert.match(video, /loop/);
  assert.match(video, /playsinline/);

  assert.match(component, /createProjectVideos/);
  assert.match(component, /videos\.disconnect\(\)/);
  assert.match(component, /viewer\.disconnect\(\)/);
  assert.match(component, /astro:before-swap/);

  // External links open in a new tab and are announced as leaving the site
  assert.match(component, /labels\.external/);
  assert.match(component, /data-dialog-external/);
  assert.match(component, /target="_blank"/);
  assert.match(component, /rel="noopener noreferrer"/);
  assert.doesNotMatch(component, /playground-external-pill/);

  // Critical: display:flex only when dialog is [open]
  assert.match(component, /dialog\[data-playground-dialog\]\[open\]\s*\{[^}]*display:\s*flex/);
  assert.doesNotMatch(component, /dialog\[data-playground-dialog\]\s*\{[^}]*display:\s*flex/);

  // Cards only render media stage (no metadata/button body block)
  assert.match(component, /data-playground-card=\{item\.id\}[\s\S]*?aria-label=\{item\.title\}/);
  assert.doesNotMatch(component, /playground-title-/);
  assert.doesNotMatch(component, /playground-btn/);
});

test('gallery cards center their natural-size media within each grid row', () => {
  const component = read('../src/components/Sections/PlaygroundList.astro');
  const gridMatch = component.match(/<div\s+class="([^"]+)"\s+data-playground-grid>/);
  assert.ok(gridMatch, 'Expected [data-playground-grid] container');
  assert.match(gridMatch[1], /\bgrid-cols-2\b/);
  assert.match(gridMatch[1], /\blg:grid-cols-4\b/);
  assert.doesNotMatch(gridMatch[1], /\bgrid-cols-1\b/);
  assert.match(component, /playground-card group self-center/);
  assert.match(component, /playground-media-stage relative w-full overflow-hidden/);
  assert.match(component, /playground-media block h-auto w-full/g);
});

test('live-preview overlay button is disabled by enableLivePreview while media and external branches stay intact', () => {
  const component = read('../src/components/Sections/PlaygroundList.astro');
  assert.match(component, /const enableLivePreview = false;/);
  assert.match(component, /const showLivePreviewButton = itemHasCode && enableLivePreview;/);
  assert.match(component, /\{showLivePreviewButton \? \([\s\S]*?data-open-mode="preview"[\s\S]*?\) : !itemHasCode && !external \? \([\s\S]*?data-open-mode="media"[\s\S]*?\) : !itemHasCode && external \? \([\s\S]*?<a[\s\S]*?target="_blank"[\s\S]*?\) : null\}/);
});
