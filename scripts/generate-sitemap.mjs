const rootUrl = new URL('..', import.meta.url)
const sitemapUrl = new URL('public/sitemap.xml', rootUrl)
const seoDataUrl = new URL('src/app/seo-data.json', rootUrl)

const rawBaseUrl = Bun.env.SITEMAP_SITE_URL || Bun.env.VITE_SITE_URL || 'https://shifteo.mosi.sh'
const BASE_URL = rawBaseUrl.replace(/\/+$/, '')

async function buildSitemap() {
  const entries = await Bun.file(seoDataUrl).json()

  // Every page in every language, each listing all its languages so search engines pair them up.
  const locales = [['en', ''], ['pt-BR', 'pt'], ['es', 'es']]
  const pathIn = (path, code) => (code ? (path === '/' ? `/${code}` : `/${code}${path}`) : path)
  const urls = entries
    .filter((entry) => !entry.noindex && !entry.unlisted)
    .flatMap((entry) => {
      const links = [...locales, ['x-default', '']]
        .map(([tag, code]) => `    <xhtml:link rel="alternate" hreflang="${tag}" href="${BASE_URL}${pathIn(entry.path, code)}"/>`)
        .join('\n')
      return locales.map(([, code]) => `  <url>\n    <loc>${BASE_URL}${pathIn(entry.path, code)}</loc>\n${links}\n  </url>`)
    })

  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`

  await Bun.write(sitemapUrl, xml)
  console.log(`[sitemap] Generated ${urls.length} entries at public/sitemap.xml using base ${BASE_URL}`)
}

buildSitemap().catch((error) => {
  console.error('[sitemap] Failed to generate sitemap', error)
  process.exitCode = 1
})
