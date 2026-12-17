import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { translations } from '../src/i18n/translations.ts';
import { createCopyEmailController } from '../src/scripts/copy-email.ts';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');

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

class FakeStyle {
  props = new Map();
  cssText = '';
  setProperty(k, v) { this.props.set(k, String(v)); }
  getPropertyValue(k) { return this.props.get(k) ?? ''; }
  removeProperty(k) { this.props.delete(k); }
}

class FakeElement extends EventTarget {
  children = [];
  parentNode = null;
  attributes = new Map();
  classList = new FakeClassList();
  style = new FakeStyle();
  hidden = false;
  readOnly = false;
  value = '';
  focusCalls = [];
  _textContent = '';

  dataset = new Proxy({}, {
    set: (target, prop, value) => {
      target[prop] = String(value);
      const attr = `data-${String(prop).replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`)}`;
      this.attributes.set(attr, String(value));
      return true;
    },
  });

  constructor(tagName = 'div') {
    super();
    this.tagName = tagName.toUpperCase();
  }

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
  focus(opts) { this.focusCalls.push(opts ?? null); }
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

function overrideGlobals(t, overrides) {
  const originals = new Map();
  for (const [key, value] of Object.entries(overrides)) {
    originals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, {
      value,
      configurable: true,
      writable: true,
    });
  }
  t.after(() => {
    for (const [key, desc] of originals) {
      if (desc) Object.defineProperty(globalThis, key, desc);
      else delete globalThis[key];
    }
  });
}

function createCopyRoot(email = 'javierroca.dev@gmail.com') {
  const root = new FakeElement('section');
  const button = new FakeElement('button');
  button.setAttribute('data-copy-email', email);
  button.setAttribute('data-success', 'Email copied');
  button.setAttribute('data-error', 'Copy failed');
  const label = new FakeElement('span');
  button.appendChild(label);
  const status = new FakeElement('span');
  status.setAttribute('data-copy-email-status', '');
  root.append(button, status);
  return { root, button, label, status };
}

test('createCopyEmailController copies via Clipboard API, isolates roots, resets, and cleans up on disconnect', async (t) => {
  const copiedValues = [];
  overrideGlobals(t, {
    document: new FakeElement('document'),
    navigator: {
      clipboard: {
        async writeText(text) {
          copiedValues.push(text);
        },
      },
    },
  });

  const nav = createCopyRoot('javierroca.dev@gmail.com');
  const footer = createCopyRoot('javierroca.dev@gmail.com');

  const navCtrl = createCopyEmailController({ root: nav.root, statusElement: nav.status, resetDelayMs: 25 });
  const footerCtrl = createCopyEmailController({ root: footer.root, resetDelayMs: 25 });
  t.after(() => {
    navCtrl.disconnect();
    footerCtrl.disconnect();
  });

  const clickFooter = new Event('click', { bubbles: true });
  Object.defineProperty(clickFooter, 'target', { value: footer.label });
  footer.root.dispatchEvent(clickFooter);

  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(copiedValues, ['javierroca.dev@gmail.com']);
  assert.equal(footer.button.classList.contains('is-copied'), true);
  assert.equal(footer.status.textContent, 'Email copied');
  assert.equal(nav.button.classList.contains('is-copied'), false);
  assert.equal(nav.status.textContent, '');

  await new Promise((r) => setTimeout(r, 40));
  assert.equal(footer.button.classList.contains('is-copied'), false);
  assert.equal(footer.status.textContent, '');

  const clickNav = new Event('click', { bubbles: true });
  Object.defineProperty(clickNav, 'target', { value: nav.button });
  nav.root.dispatchEvent(clickNav);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(nav.button.classList.contains('is-copied'), true);

  navCtrl.disconnect();
  assert.equal(nav.button.classList.contains('is-copied'), false);

  nav.root.dispatchEvent(clickNav);
  await new Promise((r) => setTimeout(r, 5));
  assert.equal(copiedValues.length, 2);
});

test('createCopyEmailController falls back to execCommand when clipboard API is unavailable and restores focus', async (t) => {
  const execCalls = [];
  const fakeBody = new FakeElement('body');
  const fakeDoc = {
    body: fakeBody,
    createElement(tag) { return new FakeElement(tag); },
    execCommand(cmd) {
      execCalls.push(cmd);
      return true;
    },
  };

  overrideGlobals(t, {
    document: fakeDoc,
    navigator: {},
  });

  const { root, button, status } = createCopyRoot('javierroca.dev@gmail.com');
  const ctrl = createCopyEmailController({ root, resetDelayMs: 100 });
  t.after(() => ctrl.disconnect());

  const clickEvent = new Event('click', { bubbles: true });
  Object.defineProperty(clickEvent, 'target', { value: button });
  root.dispatchEvent(clickEvent);

  await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual(execCalls, ['copy']);
  assert.equal(fakeBody.children.length, 0);
  assert.deepEqual(button.focusCalls, [{ preventScroll: true }]);
  assert.equal(button.classList.contains('is-copied'), true);
  assert.equal(status.textContent, 'Email copied');
});

test('homepages, Footer, Nav, and translations fulfill CTA structural contracts', () => {
  const esIndex = read('../src/pages/index.astro');
  const enIndex = read('../src/pages/en/index.astro');
  const footer = read('../src/components/Sections/Footer.astro');
  const nav = read('../src/components/Sections/Nav.astro');

  for (const page of [esIndex, enIndex]) {
    assert.doesNotMatch(page, /PlaygroundCta/);
  }

  assert.match(footer, /<footer\b/);
  assert.match(footer, /<h2\b/);
  assert.doesNotMatch(footer, /<h1\b/);
  assert.match(footer, /<div class="max-w-7xl">\s*<div class="md:max-w-\[45%\] w-full">\s*<h2\b[^>]*id="footer-cta-title"/);
  assert.match(footer, /\.container-pattern/);
  assert.match(footer, /\bw-56\b/);
  assert.match(footer, /\bbg-primary-tint\b/);
  assert.match(footer, /mobile-bubble-1/);
  assert.match(footer, /mobile-arrow/);
  const arrowCtaWrapperMatch = footer.match(
    /<div\s+class="([^"]+)">\s*<a\b[^>]*\bw-56\b[^>]*>(?:(?!<\/a>)[\s\S])*?mobile-arrow(?:(?!<\/a>)[\s\S])*?<\/a>\s*<\/div>/,
  );
  assert.ok(
    arrowCtaWrapperMatch,
    'Expected arrow CTA wrapper immediately enclosing the w-56 / mobile-arrow link',
  );
  assert.equal(arrowCtaWrapperMatch[1], 'flex justify-end shrink-0');
  assert.doesNotMatch(arrowCtaWrapperMatch[1], /justify-start/);
  assert.doesNotMatch(footer, /footer-copy-badge/);
  assert.doesNotMatch(footer, /footer-status-ring/);
  assert.doesNotMatch(footer, /mailto:/);
  assert.match(
    footer,
    /<div class="mt-8 flex flex-wrap items-center gap-3">[\s\S]*?<div class="relative inline-flex[^"]*">[\s\S]*?data-copy-email[\s\S]*?<\/button>\s*<span\s+class="footer-copied-msg\s+absolute[^"]*top-full[^"]*"[\s\S]*?>\s*\{t\('footer\.copied'\)\}\s*<\/span>\s*<\/div>[\s\S]*?https:\/\/www\.linkedin\.com\/in\/javierrocap\/[\s\S]*?\{t\('footer\.linkedin'\)\}/,
  );
  assert.match(footer, /https:\/\/github\.com\/Javierrocadev\//);
  assert.match(footer, /https:\/\/uiverse\.io\/profile\/Javierrocadev/);
  assert.match(footer, /createCopyEmailController/);
  assert.match(footer, /astro:before-swap/);

  assert.match(nav, /createCopyEmailController/);
  assert.doesNotMatch(nav, /document\.addEventListener\(["']click["']/);

  assert.equal(translations.es['footer.title.part1'], '¿Tienes algún');
  assert.equal(translations.es['footer.title.highlight'], 'Proyecto');
  assert.equal(translations.es['footer.title.part2'], '?');
  assert.equal(translations.en['footer.title.part1'], 'Do you have any');
  assert.equal(translations.en['footer.title.highlight'], 'Project');
  assert.equal(translations.en['footer.title.part2'], '?');
  assert.equal(translations.es['footer.linkedin'], 'LinkedIn');
  assert.equal(translations.en['footer.linkedin'], 'LinkedIn');

  const requiredFooterKeys = [
    'footer.text',
    'footer.title.part1',
    'footer.title.highlight',
    'footer.title.part2',
    'footer.subtitle',
    'footer.copyEmail',
    'footer.copied',
    'footer.copyError',
    'footer.linkedin',
  ];

  const removedFooterKeys = ['footer.availability', 'footer.copyHint', 'footer.mailto'];

  for (const locale of ['es', 'en']) {
    for (const key of requiredFooterKeys) {
      assert.equal(typeof translations[locale][key], 'string', `Missing ${locale}.${key}`);
      assert.ok(translations[locale][key].trim().length > 0, `Empty ${locale}.${key}`);
    }
    for (const removedKey of removedFooterKeys) {
      assert.equal(removedKey in translations[locale], false, `Unexpected ${locale}.${removedKey}`);
    }
    const playgroundCtaKeys = Object.keys(translations[locale]).filter((k) =>
      k.startsWith('playgroundCta.'),
    );
    assert.deepEqual(playgroundCtaKeys, []);
  }
});
