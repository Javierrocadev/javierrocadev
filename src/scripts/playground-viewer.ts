export type PlaygroundCodeTab = 'html' | 'css' | 'javascript';
export type PlaygroundViewMode = 'preview' | 'split' | 'code' | 'media';

export interface PlaygroundItemLike {
  id: string;
  title: string;
  description: string;
  image: {
    src: string;
    alt: string;
    width?: number | null;
    height?: number | null;
  } | null;
  video: string | null;
  link?: string | null;
  html: string;
  css: string;
  javascript: string;
  family: {
    id: string;
    title: string;
  } | null;
}

export interface PlaygroundViewerOptions<T extends PlaygroundItemLike = PlaygroundItemLike> {
  root: HTMLElement;
  transitionCards?: (targets: {element: HTMLElement; visible: boolean}[]) => void;
  items: T[];
  lang: 'es' | 'en';
  buildSrcdoc: (item: T, lang: 'es' | 'en') => string | null;
  videos?: {
    refresh(): void;
    prioritize?(video: HTMLVideoElement): void;
  };
  mediaFollow?: {
    reset(): void;
  };
  sortVariants?: (variants: T[], lang: 'es' | 'en') => T[];
}

const CODE_TABS: readonly PlaygroundCodeTab[] = ['html', 'css', 'javascript'];

function hasCode(item: PlaygroundItemLike): boolean {
  return [item.html, item.css, item.javascript].some(
    (part) => typeof part === 'string' && part.trim().length > 0,
  );
}

function getTabs(item: PlaygroundItemLike): PlaygroundCodeTab[] {
  return CODE_TABS.filter((tab) => typeof item[tab] === 'string' && item[tab].trim().length > 0);
}

function countLines(code: string): number {
  if (!code || code.trim().length === 0) return 0;
  return code.replace(/\r\n/g, '\n').split('\n').length;
}

function parseExternalLink(link: string | null | undefined): URL | null {
  if (!link) return null;
  try {
    const url = new URL(link);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}

function clearChildren(element: Element | null) {
  if (!element) return;
  if (typeof element.replaceChildren === 'function') {
    element.replaceChildren();
    return;
  }
  while (element.firstChild) {
    element.removeChild(element.firstChild);
  }
}

async function copyText(text: string, focusFallback?: HTMLElement | null): Promise<void> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  const field = document.createElement('textarea');
  field.value = text;
  field.style.cssText = 'position:fixed;left:0;top:0;opacity:0;pointer-events:none';
  field.readOnly = true;
  document.body.append(field);
  try {
    field.select();
    field.setSelectionRange(0, field.value.length);
    if (!document.execCommand('copy')) {
      throw new Error('Copy failed');
    }
  } finally {
    field.remove();
    focusFallback?.focus({preventScroll: true});
  }
}

export function createPlaygroundViewer<T extends PlaygroundItemLike>(
  options: PlaygroundViewerOptions<T>,
) {
  const {root, items, lang, buildSrcdoc, videos, mediaFollow, sortVariants} = options;
  const controller = new AbortController();
  const {signal} = controller;

  const itemsById = new Map<string, T>(items.map((item) => [item.id, item]));
  const filterButtons = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-playground-filter]'));
  const cards = Array.from(root.querySelectorAll<HTMLElement>('[data-playground-card]'));
  const emptyEl = root.querySelector<HTMLElement>('[data-playground-empty]');

  const dialog = root.querySelector<HTMLDialogElement>('[data-playground-dialog]');
  const dialogTitle = dialog?.querySelector<HTMLElement>('[data-dialog-title]') ?? null;
  const dialogDescription = dialog?.querySelector<HTMLElement>('[data-dialog-description]') ?? null;
  const variantsBar = dialog?.querySelector<HTMLElement>('[data-dialog-variants]') ?? null;
  const variantList = dialog?.querySelector<HTMLElement>('[data-dialog-variant-list]') ?? null;
  const modeGroup = dialog?.querySelector<HTMLElement>('[data-dialog-mode-group]') ?? null;
  const modeButtons = Array.from(dialog?.querySelectorAll<HTMLButtonElement>('[data-view-mode]') ?? []);
  const reloadBtn = dialog?.querySelector<HTMLButtonElement>('[data-dialog-reload]') ?? null;
  const closeBtn = dialog?.querySelector<HTMLButtonElement>('[data-dialog-close]') ?? null;
  const workspace = dialog?.querySelector<HTMLElement>('[data-dialog-workspace]') ?? null;
  const previewPane = dialog?.querySelector<HTMLElement>('[data-preview-pane]') ?? null;
  const previewHost = dialog?.querySelector<HTMLElement>('[data-preview-host]') ?? null;
  const mediaFallback = dialog?.querySelector<HTMLElement>('[data-media-fallback]') ?? null;
  const codePane = dialog?.querySelector<HTMLElement>('[data-code-pane]') ?? null;
  const codeTabs = Array.from(dialog?.querySelectorAll<HTMLButtonElement>('[data-code-tab]') ?? []);
  const codeScroll = dialog?.querySelector<HTMLElement>('[data-code-scroll]') ?? null;
  const codeOutput = dialog?.querySelector<HTMLElement>('[data-code-output]') ?? null;
  const copyCodeBtn = dialog?.querySelector<HTMLButtonElement>('[data-copy-code]') ?? null;
  const copyBundleBtn = dialog?.querySelector<HTMLButtonElement>('[data-copy-bundle]') ?? null;
  const copyStatus = dialog?.querySelector<HTMLElement>('[data-copy-status]') ?? null;
  const externalLink = dialog?.querySelector<HTMLAnchorElement>('[data-dialog-external]') ?? null;
  const externalLinkLabel = dialog?.querySelector<HTMLElement>('[data-dialog-external-label]') ?? null;

  const desktopQuery =
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 1024px)')
      : null;

  let selectedFamilyId: string | null = null;
  let activeItem: T | null = null;
  let mountedIframeItemId: string | null = null;
  let activeMode: PlaygroundViewMode = 'preview';
  let activeTab: PlaygroundCodeTab = 'html';
  let lastTrigger: HTMLElement | null = null;
  let isScrollLocked = false;
  let previousHtmlOverflow = '';
  let isDisconnecting = false;
  let copying = false;
  const copyResetTimers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

  function clearCopyFeedback() {
    for (const [button, timer] of copyResetTimers) {
      clearTimeout(timer);
      button.classList.remove('is-copied');
    }
    copyResetTimers.clear();
    if (copyStatus) copyStatus.textContent = '';
  }

  function lockDocumentScroll() {
    if (isScrollLocked || typeof document === 'undefined' || !document.documentElement?.style) return;
    previousHtmlOverflow = document.documentElement.style.overflow;
    document.documentElement.style.overflow = 'hidden';
    isScrollLocked = true;
  }

  function unlockDocumentScroll() {
    if (!isScrollLocked || typeof document === 'undefined' || !document.documentElement?.style) return;
    document.documentElement.style.overflow = previousHtmlOverflow;
    isScrollLocked = false;
  }

  function pauseGalleryVideos() {
    root.querySelectorAll('video').forEach((video) => {
      if (dialog && dialog.contains(video)) return;
      video.pause();
    });
  }

  function syncUrlItem(id: string | null) {
    if (typeof window === 'undefined' || !window.history?.replaceState || !window.location?.href) return;
    try {
      const url = new URL(window.location.href);
      if (id) url.searchParams.set('item', id);
      else url.searchParams.delete('item');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    } catch {
      // Ignore invalid test URLs.
    }
  }

  function applyFamilyFilter(familyId: string | null, animate = true) {
    if (animate && selectedFamilyId === familyId) return;
    selectedFamilyId = familyId;
    const targets = cards.map(element => ({
      element,
      visible: !familyId || element.dataset.familyId === familyId,
    }));

    for (const button of filterButtons) {
      const filterValue = button.dataset.playgroundFilter || '';
      const pressed = filterValue ? selectedFamilyId === filterValue : !selectedFamilyId;
      button.setAttribute('aria-pressed', String(pressed));
    }

    if (emptyEl) {
      emptyEl.hidden = targets.some(target => target.visible);
    }

    mediaFollow?.reset();
    for (const {element, visible} of targets) {
      if (!visible) element.querySelectorAll('video').forEach(video => video.pause());
    }
    if (animate && options.transitionCards) {
      options.transitionCards(targets);
    } else {
      for (const {element, visible} of targets) element.hidden = !visible;
      videos?.refresh();
    }
  }

  function unmountPreviewIframe() {
    clearChildren(previewHost);
    mountedIframeItemId = null;
  }

  function clearMediaFallback() {
    if (mediaFallback) {
      mediaFallback.querySelectorAll('video').forEach((video) => {
        video.pause();
        video.removeAttribute('src');
        if (typeof video.load === 'function') video.load();
      });
      clearChildren(mediaFallback);
      mediaFallback.hidden = true;
    }
  }

  function mountPreviewIframe(item: T, forceReload = false) {
    if (!previewHost) return;
    if (!forceReload && mountedIframeItemId === item.id && previewHost.querySelector('iframe')) {
      return;
    }

    const srcdoc = buildSrcdoc(item, lang);
    unmountPreviewIframe();
    if (!srcdoc) return;

    const iframe = document.createElement('iframe');
    iframe.className = 'playground-iframe';
    iframe.setAttribute('sandbox', 'allow-scripts allow-downloads');
    iframe.setAttribute('referrerpolicy', 'no-referrer');
    iframe.title = item.title;
    iframe.srcdoc = srcdoc;
    previewHost.appendChild(iframe);
    mountedIframeItemId = item.id;
  }

  function renderMediaFallback(item: T) {
    clearMediaFallback();
    if (!mediaFallback) return;
    mediaFallback.hidden = false;

    if (item.video) {
      const video = document.createElement('video');
      video.className = 'playground-fallback-media';
      video.src = item.video;
      if (item.image?.src) video.poster = item.image.src;
      video.controls = true;
      video.playsInline = true;
      video.loop = true;
      video.setAttribute('aria-label', item.title);
      mediaFallback.appendChild(video);
      return;
    }

    if (item.image?.src) {
      const img = document.createElement('img');
      img.className = 'playground-fallback-media';
      img.src = item.image.src;
      img.alt = item.image.alt || item.title;
      mediaFallback.appendChild(img);
    }
  }

  function renderCodePane(item: T) {
    const availableTabs = getTabs(item);
    if (availableTabs.length === 0) return;

    if (!availableTabs.includes(activeTab)) {
      activeTab = availableTabs[0];
    }

    for (const tabButton of codeTabs) {
      const tabName = tabButton.dataset.codeTab as PlaygroundCodeTab | undefined;
      if (!tabName) continue;
      const code = item[tabName] || '';
      const hasTabCode = code.trim().length > 0;
      tabButton.hidden = !hasTabCode;
      tabButton.setAttribute('aria-pressed', String(tabName === activeTab));

      const lineBadge = tabButton.querySelector<HTMLElement>('[data-tab-lines]');
      if (lineBadge) {
        lineBadge.textContent = hasTabCode ? String(countLines(code)) : '';
      }
    }

    if (codeOutput) {
      codeOutput.textContent = item[activeTab] || '';
    }
    if (codeScroll) {
      codeScroll.scrollTop = 0;
      codeScroll.scrollLeft = 0;
    }
    if (copyBundleBtn) {
      copyBundleBtn.hidden = availableTabs.length < 2;
    }
  }

  function renderVariants(item: T) {
    if (!variantsBar || !variantList) return;
    clearChildren(variantList);

    if (!item.family) {
      variantsBar.hidden = true;
      return;
    }

    const rawSiblings = items.filter((entry) => entry.family?.id === item.family?.id);
    if (rawSiblings.length <= 1) {
      variantsBar.hidden = true;
      return;
    }

    const siblings = sortVariants ? sortVariants(rawSiblings, lang) : rawSiblings;
    variantsBar.hidden = false;

    for (const sibling of siblings) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'playground-variant-btn';
      button.setAttribute('data-variant-id', sibling.id);
      button.setAttribute('aria-pressed', String(sibling.id === item.id));
      button.textContent = sibling.title;
      variantList.appendChild(button);
    }
  }

  function renderExternalLink(item: T) {
    if (!externalLink) return;
    const url = parseExternalLink(item.link);
    if (!url) {
      externalLink.hidden = true;
      externalLink.removeAttribute('href');
      return;
    }

    const host = url.hostname.replace(/^www\./, '');
    const label = lang === 'en' ? `Go to ${host}` : `Ir a ${host}`;
    externalLink.hidden = false;
    externalLink.href = url.href;
    externalLink.setAttribute(
      'aria-label',
      lang === 'en' ? `${label} (opens in a new tab)` : `${label} (se abre en otra pestaña)`,
    );
    if (externalLinkLabel) externalLinkLabel.textContent = label;
  }

  function normalizeRequestedMode(item: T, requested: PlaygroundViewMode): PlaygroundViewMode {
    if (!hasCode(item)) return 'media';
    const mode = requested === 'media' ? 'preview' : requested;
    if (mode === 'split' && desktopQuery && !desktopQuery.matches) {
      return 'preview';
    }
    return mode;
  }

  function applyModeAndRender(item: T, mode: PlaygroundViewMode, forceReloadIframe = false) {
    const itemHasCode = hasCode(item);
    activeMode = normalizeRequestedMode(item, mode);

    if (workspace) {
      workspace.setAttribute('data-mode', activeMode);
    }

    if (modeGroup) modeGroup.hidden = !itemHasCode;
    if (reloadBtn) reloadBtn.hidden = !itemHasCode || activeMode === 'code';

    for (const button of modeButtons) {
      const btnMode = button.dataset.viewMode as PlaygroundViewMode | undefined;
      button.setAttribute('aria-pressed', String(btnMode === activeMode));
    }

    if (!itemHasCode) {
      unmountPreviewIframe();
      if (previewPane) previewPane.hidden = false;
      if (previewHost) previewHost.hidden = true;
      if (codePane) codePane.hidden = true;
      renderMediaFallback(item);
      return;
    }

    clearMediaFallback();
    if (previewHost) previewHost.hidden = activeMode === 'code';
    if (previewPane) previewPane.hidden = activeMode === 'code';
    if (codePane) codePane.hidden = activeMode === 'preview';

    if (activeMode === 'preview' || activeMode === 'split') {
      mountPreviewIframe(item, forceReloadIframe);
    } else {
      unmountPreviewIframe();
    }

    renderCodePane(item);
  }

  function renderActiveItem(item: T, requestedMode: PlaygroundViewMode, forceReloadIframe = false) {
    activeItem = item;
    if (dialogTitle) dialogTitle.textContent = item.title;
    if (dialogDescription) dialogDescription.textContent = item.description;
    renderExternalLink(item);

    clearCopyFeedback();
    renderVariants(item);
    applyModeAndRender(item, requestedMode, forceReloadIframe);
  }

  function openItem(id: string, requestedMode: PlaygroundViewMode = 'preview', trigger?: HTMLElement | null) {
    if (!dialog) return;
    const item = itemsById.get(id);
    if (!item) return;

    if (trigger) {
      lastTrigger = trigger;
    }

    pauseGalleryVideos();
    lockDocumentScroll();

    const isSameItem = activeItem?.id === item.id;
    renderActiveItem(item, requestedMode, !isSameItem);
    syncUrlItem(item.id);

    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') {
        dialog.showModal();
      } else {
        dialog.setAttribute('open', '');
      }
    }
  }

  function teardownDialogState() {
    unmountPreviewIframe();
    clearMediaFallback();
    clearCopyFeedback();
    unlockDocumentScroll();
    activeItem = null;
  }

  function handleDialogClosed() {
    teardownDialogState();
    if (isDisconnecting) return;
    syncUrlItem(null);
    videos?.refresh();
    if (lastTrigger && lastTrigger.isConnected && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus();
    }
    lastTrigger = null;
  }

  async function triggerCopy(button: HTMLButtonElement, text: string) {
    if (copying || !text) return;
    copying = true;
    const existingTimer = copyResetTimers.get(button);
    if (existingTimer) clearTimeout(existingTimer);

    try {
      await copyText(text, button);
      if (signal.aborted) return;
      button.classList.add('is-copied');
      if (copyStatus) copyStatus.textContent = button.dataset.success || '';
      const timer = setTimeout(() => {
        button.classList.remove('is-copied');
        copyResetTimers.delete(button);
        if (copyStatus) copyStatus.textContent = '';
      }, 2000);
      copyResetTimers.set(button, timer);
    } catch {
      if (signal.aborted) return;
      button.classList.remove('is-copied');
      if (copyStatus) copyStatus.textContent = button.dataset.error || '';
    } finally {
      copying = false;
    }
  }

  for (const button of filterButtons) {
    button.addEventListener(
      'click',
      () => {
        const filterValue = button.dataset.playgroundFilter || '';
        if (!filterValue || selectedFamilyId === filterValue) {
          applyFamilyFilter(null);
        } else {
          applyFamilyFilter(filterValue);
        }
      },
      {signal},
    );
  }

  root.addEventListener(
    'click',
    (event) => {
      const target = event.target as Element | null;
      const trigger = target?.closest?.('[data-playground-open]') as HTMLElement | null;
      if (!trigger) return;
      const itemId = trigger.getAttribute('data-playground-open');
      if (!itemId) return;
      const modeAttr = trigger.getAttribute('data-open-mode') as PlaygroundViewMode | null;
      openItem(itemId, modeAttr || 'preview', trigger);
    },
    {signal},
  );

  if (dialog) {
    dialog.addEventListener('close', handleDialogClosed, {signal});

    dialog.addEventListener(
      'click',
      (event) => {
        if (event.target === dialog) {
          dialog.close();
        }
      },
      {signal},
    );

    closeBtn?.addEventListener('click', () => dialog.close(), {signal});

    reloadBtn?.addEventListener(
      'click',
      () => {
        if (!activeItem || !hasCode(activeItem)) return;
        mountPreviewIframe(activeItem, true);
      },
      {signal},
    );

    for (const button of modeButtons) {
      button.addEventListener(
        'click',
        () => {
          if (!activeItem) return;
          const nextMode = button.dataset.viewMode as PlaygroundViewMode | undefined;
          if (!nextMode) return;
          applyModeAndRender(activeItem, nextMode, false);
        },
        {signal},
      );
    }

    variantList?.addEventListener(
      'click',
      (event) => {
        const target = event.target as Element | null;
        const variantBtn = target?.closest?.('[data-variant-id]') as HTMLElement | null;
        const nextId = variantBtn?.getAttribute('data-variant-id');
        if (!nextId || nextId === activeItem?.id) return;
        const nextItem = itemsById.get(nextId);
        if (!nextItem) return;
        const preservedMode =
          hasCode(nextItem) && activeMode !== 'media' ? activeMode : hasCode(nextItem) ? 'preview' : 'media';
        renderActiveItem(nextItem, preservedMode, true);
        syncUrlItem(nextItem.id);
      },
      {signal},
    );

    for (const tabButton of codeTabs) {
      tabButton.addEventListener(
        'click',
        () => {
          if (!activeItem) return;
          const tab = tabButton.dataset.codeTab as PlaygroundCodeTab | undefined;
          if (!tab || !(activeItem[tab] || '').trim()) return;
          activeTab = tab;
          renderCodePane(activeItem);
        },
        {signal},
      );
    }

    copyCodeBtn?.addEventListener(
      'click',
      () => {
        if (!activeItem) return;
        void triggerCopy(copyCodeBtn, activeItem[activeTab] || '');
      },
      {signal},
    );

    copyBundleBtn?.addEventListener(
      'click',
      () => {
        if (!activeItem) return;
        const bundle = buildSrcdoc(activeItem, lang);
        if (bundle) void triggerCopy(copyBundleBtn, bundle);
      },
      {signal},
    );
  }

  desktopQuery?.addEventListener?.(
    'change',
    () => {
      if (!dialog?.open || !activeItem) return;
      if (!desktopQuery.matches && activeMode === 'split') {
        applyModeAndRender(activeItem, 'preview', false);
      }
    },
    {signal},
  );

  // Initialize filter state and optional ?item= deep link.
  applyFamilyFilter(null, false);
  if (typeof window !== 'undefined' && window.location?.search) {
    const initialId = new URLSearchParams(window.location.search).get('item');
    if (initialId && itemsById.has(initialId)) {
      openItem(initialId, 'preview');
    }
  }

  return {
    openItem,
    applyFamilyFilter,
    close() {
      dialog?.close();
    },
    disconnect() {
      isDisconnecting = true;
      controller.abort();
      if (dialog?.open) {
        dialog.close();
      }
      teardownDialogState();
      lastTrigger = null;
      isDisconnecting = false;
    },
  };
}
