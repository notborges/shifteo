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
  structuredData?: unknown[]
}

const SEO_ENTRIES: SeoEntry[] = seoConfig as SeoEntry[]
const ENTRY_BY_NAME = new Map(SEO_ENTRIES.map((entry) => [entry.name, entry]))

const SITE_URL = (import.meta.env.VITE_SITE_URL as string | undefined)?.replace(/\/+$/, '') || 'https://shifteo.mosi.sh'
const DEFAULT_IMAGE = `${SITE_URL}/og-image.jpg`
const DEFAULT_IMAGE_ALT = 'Shifteo comparing a photo of Symi harbour: the original JPEG is 3.13 MB, the WebP is 657 KB, 79% smaller'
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

function applyStructuredData(entries: unknown[] | undefined, code: Locale) {
  document.head.querySelectorAll('script[type="application/ld+json"]').forEach(tag => tag.remove())
  for (const entry of entries ?? []) {
    const script = document.createElement('script')
    script.type = 'application/ld+json'
    script.textContent = JSON.stringify(entry).replaceAll('{{siteUrl}}', SITE_URL).replaceAll('"inLanguage":"en"', `"inLanguage":"${LOCALE_TAGS[code]}"`)
    document.head.appendChild(script)
  }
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

  document.title = title

  setMetaContent('name', 'description', description)
  setMetaContent('property', 'og:title', title)
  setMetaContent('property', 'og:description', description)
  setMetaContent('property', 'og:type', 'website')
  setMetaContent('property', 'og:site_name', 'Shifteo')
  setMetaContent('property', 'og:image', DEFAULT_IMAGE)
  setMetaContent('property', 'og:image:type', 'image/jpeg')
  setMetaContent('property', 'og:image:width', '1200')
  setMetaContent('property', 'og:image:height', '630')
  setMetaContent('property', 'og:image:alt', DEFAULT_IMAGE_ALT)
  setMetaContent('name', 'twitter:card', 'summary_large_image')
  setMetaContent('name', 'twitter:title', title)
  setMetaContent('name', 'twitter:description', description)
  setMetaContent('name', 'twitter:image', DEFAULT_IMAGE)
  setMetaContent('name', 'twitter:image:alt', DEFAULT_IMAGE_ALT)
  setMetaContent('name', 'robots', entry.noindex ? 'noindex, follow' : 'index, follow')
  if (pageUrl) setMetaContent('property', 'og:url', pageUrl)
  else document.head.querySelector('meta[property="og:url"]')?.remove()

  setMetaContent('property', 'og:locale', OG_LOCALE[code])
  setCanonical(pageUrl)
  setAlternates(entry.unlisted ? undefined : entry.path)
  applyStructuredData(entry.structuredData, code)
}
