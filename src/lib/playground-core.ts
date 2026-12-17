export type TranslatedText = {
  es?: string;
  en?: string;
};

export type PlaygroundCodeTab = 'html' | 'css' | 'javascript';

export interface PlaygroundCodeSource {
  html?: string | null;
  css?: string | null;
  javascript?: string | null;
}

export interface PlaygroundFamily {
  id: string;
  title: string;
}

export interface PlaygroundFamilySummary extends PlaygroundFamily {
  count: number;
}

export interface PlaygroundItem {
  id: string;
  title: string;
  description: string;
  image: {
    src: string;
    alt: string;
    width: number | null;
    height: number | null;
  } | null;
  video: string | null;
  link: string | null;
  html: string;
  css: string;
  javascript: string;
  family: PlaygroundFamily | null;
  createdAt: string | null;
}

export interface StoredPlaygroundItem {
  _id: string;
  _createdAt?: string | null;
  title?: TranslatedText;
  description?: TranslatedText;
  image?: {
    url?: string | null;
    alt?: TranslatedText;
    width?: number | null;
    height?: number | null;
  } | null;
  video?: string | null;
  link?: string | null;
  html?: string | null;
  css?: string | null;
  javascript?: string | null;
  family?: {
    _id: string;
    title?: string | null;
  } | null;
}

const CODE_TABS: readonly PlaygroundCodeTab[] = ['html', 'css', 'javascript'];

const translate = (text: TranslatedText | undefined, lang: 'es' | 'en'): string =>
  text?.[lang] || text?.es || text?.en || '';

const matchesFamilyTitle = (item: Pick<PlaygroundItem, 'title' | 'family'>): boolean =>
  Boolean(
    item.family &&
      item.title.trim().toLowerCase() === item.family.title.trim().toLowerCase(),
  );

export function hasPlaygroundCode(code: PlaygroundCodeSource): boolean {
  return [code.html, code.css, code.javascript].some(
    (part) => typeof part === 'string' && part.trim().length > 0,
  );
}

export function getAvailableCodeTabs(code: PlaygroundCodeSource): PlaygroundCodeTab[] {
  return CODE_TABS.filter((tab) => {
    const value = code[tab];
    return typeof value === 'string' && value.trim().length > 0;
  });
}

export function countCodeLines(code: string | null | undefined): number {
  if (!code || code.trim().length === 0) return 0;
  return code.replace(/\r\n/g, '\n').split('\n').length;
}

export function buildPlaygroundSrcdoc(
  code: PlaygroundCodeSource,
  lang: 'es' | 'en' = 'es',
): string | null {
  if (!hasPlaygroundCode(code)) return null;

  const rawHtml = typeof code.html === 'string' ? code.html : '';
  const rawCss = typeof code.css === 'string' ? code.css : '';
  const rawJs = typeof code.javascript === 'string' ? code.javascript : '';

  const safeCss = rawCss.replace(/<\/(style)/gi, '<\\/$1');
  const safeJs = rawJs.replace(/<\/(script)/gi, '<\\/$1');

  const styleTag = safeCss.trim().length > 0 ? `<style>\n${safeCss}\n</style>` : '';
  const scriptTag = safeJs.trim().length > 0 ? `<script>\n${safeJs}\n</script>` : '';

  const isFullDocument = /(?:<!doctype\s+html|<html[\s>])/i.test(rawHtml);

  if (isFullDocument) {
    let doc = rawHtml;

    if (styleTag) {
      if (/<\/head>/i.test(doc)) {
        doc = doc.replace(/<\/head>/i, (match) => `${styleTag}\n${match}`);
      } else if (/<html[^>]*>/i.test(doc)) {
        doc = doc.replace(/<html[^>]*>/i, (match) => `${match}\n<head>\n${styleTag}\n</head>`);
      } else {
        doc = `${styleTag}\n${doc}`;
      }
    }

    if (scriptTag) {
      if (/<\/body>/i.test(doc)) {
        doc = doc.replace(/<\/body>/i, (match) => `${scriptTag}\n${match}`);
      } else if (/<\/html>/i.test(doc)) {
        doc = doc.replace(/<\/html>/i, (match) => `${scriptTag}\n${match}`);
      } else {
        doc = `${doc}\n${scriptTag}`;
      }
    }

    return doc;
  }

  return [
    '<!DOCTYPE html>',
    `<html lang="${lang}">`,
    '<head>',
    '<meta charset="UTF-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1.0">',
    '<style>',
    '*, *::before, *::after { box-sizing: border-box; }',
    'html, body { margin: 0; min-height: 100%; }',
    'body { display: grid; place-items: center; min-height: 100vh; background: #f7f7f7; font-family: system-ui, -apple-system, sans-serif; }',
    '</style>',
    styleTag,
    '</head>',
    '<body>',
    rawHtml,
    scriptTag,
    '</body>',
    '</html>',
  ]
    .filter((section) => section.length > 0)
    .join('\n');
}

export function sortFamilyVariants(
  variants: PlaygroundItem[],
  lang: 'es' | 'en',
): PlaygroundItem[] {
  return [...variants].sort((a, b) => {
    const aMatches = matchesFamilyTitle(a);
    const bMatches = matchesFamilyTitle(b);
    if (aMatches !== bMatches) return aMatches ? -1 : 1;

    const aHasImage = Boolean(a.image?.src);
    const bHasImage = Boolean(b.image?.src);
    if (aHasImage !== bHasImage) return aHasImage ? -1 : 1;

    return a.title.localeCompare(b.title, lang);
  });
}

export function normalizePlaygroundItems(
  rawItems: StoredPlaygroundItem[] | null | undefined,
  lang: 'es' | 'en',
): PlaygroundItem[] {
  const normalized = (rawItems || [])
    .filter((item): item is StoredPlaygroundItem => Boolean(item && item._id))
    .map((item) => {
      const title = translate(item.title, lang);
      const familyTitle = item.family?.title?.trim() ?? '';
      return {
        id: item._id,
        title,
        description: translate(item.description, lang),
        image: item.image?.url
          ? {
              src: item.image.url,
              alt: translate(item.image.alt, lang) || title,
              width: typeof item.image.width === 'number' ? item.image.width : null,
              height: typeof item.image.height === 'number' ? item.image.height : null,
            }
          : null,
        video: item.video || null,
        link: typeof item.link === 'string' && item.link.trim() ? item.link.trim() : null,
        html: typeof item.html === 'string' ? item.html : '',
        css: typeof item.css === 'string' ? item.css : '',
        javascript: typeof item.javascript === 'string' ? item.javascript : '',
        family:
          item.family?._id && familyTitle
            ? { id: item.family._id, title: familyTitle }
            : null,
        createdAt: item._createdAt ?? null,
      } satisfies PlaygroundItem;
    });

  return normalized.sort((a, b) => {
    const aTime = a.createdAt ? Date.parse(a.createdAt) : Number.NaN;
    const bTime = b.createdAt ? Date.parse(b.createdAt) : Number.NaN;
    const aValid = Number.isFinite(aTime);
    const bValid = Number.isFinite(bTime);

    if (aValid && bValid && aTime !== bTime) {
      return bTime - aTime;
    }
    if (aValid !== bValid) {
      return aValid ? -1 : 1;
    }

    const aMatches = matchesFamilyTitle(a);
    const bMatches = matchesFamilyTitle(b);
    if (aMatches !== bMatches) return aMatches ? -1 : 1;

    const aHasImage = Boolean(a.image?.src);
    const bHasImage = Boolean(b.image?.src);
    if (aHasImage !== bHasImage) return aHasImage ? -1 : 1;

    const titleDiff = a.title.localeCompare(b.title, lang);
    if (titleDiff !== 0) return titleDiff;

    return a.id.localeCompare(b.id);
  });
}

export function extractPlaygroundFamilies(
  items: PlaygroundItem[],
): PlaygroundFamilySummary[] {
  const families = new Map<string, PlaygroundFamilySummary>();

  for (const item of items) {
    if (!item.family) continue;
    const existing = families.get(item.family.id);
    if (existing) {
      existing.count += 1;
    } else {
      families.set(item.family.id, {
        id: item.family.id,
        title: item.family.title,
        count: 1,
      });
    }
  }

  return Array.from(families.values()).sort((a, b) => a.title.localeCompare(b.title));
}
