import {sanityClient} from './sanity'
import {
  normalizePlaygroundItems,
  type PlaygroundItem,
  type StoredPlaygroundItem,
} from './playground-core'

export async function getPlaygroundItems(lang: 'es' | 'en'): Promise<PlaygroundItem[]> {
  const items = await sanityClient.withConfig({useCdn: false}).fetch<StoredPlaygroundItem[] | null>(`
    *[_type == "playground"] | order(_createdAt desc, _id asc) {
      _id,
      _createdAt,
      title,
      description,
      image{"url": asset->url, alt, "width": asset->metadata.dimensions.width, "height": asset->metadata.dimensions.height},
      "video": video.asset->url,
      link,
      html,
      css,
      javascript,
      family->{_id, title}
    }
  `)
  return normalizePlaygroundItems(items, lang)
}

export {
  buildPlaygroundSrcdoc,
  countCodeLines,
  extractPlaygroundFamilies,
  getAvailableCodeTabs,
  hasPlaygroundCode,
  sortFamilyVariants,
  type PlaygroundCodeSource,
  type PlaygroundCodeTab,
  type PlaygroundFamily,
  type PlaygroundFamilySummary,
  type PlaygroundItem,
  type StoredPlaygroundItem,
  type TranslatedText,
} from './playground-core'
