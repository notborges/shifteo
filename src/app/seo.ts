import type { RouteLocationNormalized } from 'vue-router'
import seoConfig from '@/app/seo-data.json'
import { LOCALES, LOCALE_TAGS, localizePath, type Locale } from '@/i18n'

interface SeoEntry {
  name: string
  path: string
  title: string
  description: string
  /** The title and description in each other language. */
  i18n?: Partial<Record<Locale, { title: string; description: string }>>
  noindex?: boolean
  /** Not a page of its own: no canonical URL and no sitemap entry. */
  unlisted?: boolean
  /** The site graph (WebSite, Person, WebApplication), given once on the home entry and used on every page. */
  structuredData?: unknown[]
  /** The share image, when the page has its own: a path under the site. */
  image?: string
}

const SEO_ENTRIES: SeoEntry[] = seoConfig as SeoEntry[]
const ENTRY_BY_NAME = new Map(SEO_ENTRIES.map((entry) => [entry.name, entry]))

const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/+$/, '') || 'https://shifteo.mosi.sh'
const DEFAULT_IMAGE = '/og-image.jpg'
/** What each share image shows, for people who can't see it, in each language. */
const IMAGE_ALT: Record<string, Record<Locale, string>> = {
  '/og-image.jpg': {
    en: 'Shifteo comparing a frame of a beach video, MOV 9.22 MB against MP4 3.79 MB, and a photo of Symi harbour, JPEG 3.13 MB against WebP 657 KB',
    pt: 'O Shifteo comparando um quadro de um vídeo de praia, MOV de 9,22 MB contra MP4 de 3,79 MB, e uma foto do porto de Symi, JPEG de 3,13 MB contra WebP de 657 KB',
    es: 'Shifteo comparando un fotograma de un vídeo de playa, MOV de 9,22 MB frente a MP4 de 3,79 MB, y una foto del puerto de Symi, JPEG de 3,13 MB frente a WebP de 657 KB'
  },
  '/og-video.jpg': {
    en: 'Shifteo comparing a frame of a beach video: the original MOV is 9.22 MB, the MP4 is 3.79 MB, 59% smaller',
    pt: 'O Shifteo comparando um quadro de um vídeo de praia: o MOV original tem 9,22 MB, o MP4 tem 3,79 MB, 59% menor',
    es: 'Shifteo comparando un fotograma de un vídeo de playa: el MOV original pesa 9,22 MB y el MP4, 3,79 MB, un 59% menos'
  }
}

/** Each share image is drawn in every language: /og-image.jpg, /og-image-pt.jpg, /og-image-es.jpg. */
function imageIn(path: string, code: Locale): string {
  return code === 'en' ? path : path.replace(/\.jpg$/, `-${code}.jpg`)
}
const SITE_GRAPH = ((ENTRY_BY_NAME.get('home')?.structuredData?.[0] as { '@graph'?: unknown[] } | undefined)?.['@graph']) ?? []
const OG_LOCALE: Record<Locale, string> = { en: 'en_US', pt: 'pt_BR', es: 'es_ES' }

function ensureMetaTag(key: 'name' | 'property', value: string) {
  let tag = document.head.querySelector(`meta[${key}="${value}"]`)
  if (!tag) {
    tag = document.createElement('meta')
    tag.setAttribute(key, value)
    document.head.appendChild(tag)
  }
  return tag as HTMLMetaElement
}

function setMetaContent(key: 'name' | 'property', id: string, content: string) {
  const tag = ensureMetaTag(key, id)
  tag.setAttribute('content', content)
}

function setCanonical(url: string | undefined) {
  if (!url) {
    document.head.querySelector('link[rel="canonical"]')?.remove()
    return
  }
  let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]')
  if (!link) {
    link = document.createElement('link')
    link.setAttribute('rel', 'canonical')
    document.head.appendChild(link)
  }
  link.setAttribute('href', url)
}

/** One link per language, so search engines send each reader to their own copy of the page. */
function setAlternates(path: string | undefined) {
  document.head.querySelectorAll('link[rel="alternate"][hreflang]').forEach(link => link.remove())
  if (!path) return
  const links = [...LOCALES.map(code => [LOCALE_TAGS[code], code] as const), ['x-default', 'en'] as const]
  for (const [hreflang, code] of links) {
    const link = document.createElement('link')
    link.rel = 'alternate'
    link.hreflang = hreflang
    link.href = `${SITE_URL}${localizePath(path, code)}`
    document.head.appendChild(link)
  }
}

/**
 * One graph per page: the site, its author and the app, and this page as a WebPage about the app,
 * so search engines and answer engines can tell what the page is and what Shifteo does.
 */
function applyStructuredData(page: { url: string; title: string; description: string; image: string } | null, code: Locale) {
  document.head.querySelectorAll('script[type="application/ld+json"]').forEach(tag => tag.remove())
  if (!page) return
  const graph = {
    '@context': 'https://schema.org',
    '@graph': [
      ...SITE_GRAPH,
      {
        '@type': 'WebPage',
        '@id': `${page.url}#webpage`,
        url: page.url,
        name: page.title,
        description: page.description,
        inLanguage: 'en',
        isPartOf: { '@id': '{{siteUrl}}/#website' },
        about: { '@id': '{{siteUrl}}/#app' },
        primaryImageOfPage: { '@type': 'ImageObject', url: page.image }
      }
    ]
  }
  const script = document.createElement('script')
  script.type = 'application/ld+json'
  script.textContent = JSON.stringify(graph).replaceAll('{{siteUrl}}', SITE_URL).replaceAll('"inLanguage":"en"', `"inLanguage":"${LOCALE_TAGS[code]}"`)
  document.head.appendChild(script)
}

function resolveSeoEntry(route: RouteLocationNormalized): SeoEntry {
  const seoKey = route.meta?.seoKey as string | undefined
  return (seoKey && ENTRY_BY_NAME.get(seoKey)) || ENTRY_BY_NAME.get('not-found')!
}

export function applyRouteSeo(route: RouteLocationNormalized) {
  const entry = resolveSeoEntry(route)
  const code = (route.meta?.locale as Locale | undefined) ?? 'en'
  const { title, description } = entry.i18n?.[code] ?? entry
  const path = entry.unlisted ? undefined : localizePath(entry.path, code)
  const pageUrl = path && `${SITE_URL}${path}`
  const imagePath = entry.image ?? DEFAULT_IMAGE
  const image = `${SITE_URL}${imageIn(imagePath, code)}`
  const imageAlt = (IMAGE_ALT[imagePath] ?? IMAGE_ALT[DEFAULT_IMAGE]!)[code]

  document.title = title

  setMetaContent('name', 'description', description)
  setMetaContent('property', 'og:title', title)
  setMetaContent('property', 'og:description', description)
  setMetaContent('property', 'og:type', 'website')
  setMetaContent('property', 'og:site_name', 'Shifteo')
  setMetaContent('property', 'og:image', image)
  setMetaContent('property', 'og:image:type', 'image/jpeg')
  setMetaContent('property', 'og:image:width', '1200')
  setMetaContent('property', 'og:image:height', '630')
  setMetaContent('property', 'og:image:alt', imageAlt)
  setMetaContent('name', 'twitter:card', 'summary_large_image')
  setMetaContent('name', 'twitter:title', title)
  setMetaContent('name', 'twitter:description', description)
  setMetaContent('name', 'twitter:image', image)
  setMetaContent('name', 'twitter:image:alt', imageAlt)
  setMetaContent('name', 'robots', entry.noindex ? 'noindex, follow' : 'index, follow')
  if (pageUrl) setMetaContent('property', 'og:url', pageUrl)
  else document.head.querySelector('meta[property="og:url"]')?.remove()

  setMetaContent('property', 'og:locale', OG_LOCALE[code])
  setCanonical(pageUrl)
  setAlternates(entry.unlisted ? undefined : entry.path)
  applyStructuredData(pageUrl && !entry.noindex ? { url: pageUrl, title, description, image } : null, code)
}
