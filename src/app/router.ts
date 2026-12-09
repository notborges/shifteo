import { createRouter, createWebHistory, type RouteComponent, type RouteRecordRaw } from 'vue-router'
import { applyRouteSeo } from '@/app/seo'
import { LOCALES, LOCALE_TAGS, locale, type Locale } from '@/i18n'

type Load = () => Promise<RouteComponent>

/** Each page once; every language gets its own copy at /pt/…, /es/…. */
const HOME: Load = () => import('@/pages/Home.vue')
const PAGES: { name: string; path: string; load: Load; file?: string; mode?: 'video' }[] = [
  { name: 'home', path: '/', load: HOME },
  { name: 'video', path: '/video', load: HOME, mode: 'video' },
  { name: 'licenses', path: '/licenses', load: () => import('@/pages/Licenses.vue'), file: 'Licenses' },
  { name: 'privacy', path: '/privacy', load: () => import('@/pages/Privacy.vue'), file: 'Privacy' },
  { name: 'guides', path: '/guides', load: () => import('@/pages/guides/Guides.vue'), file: 'Guides' },
  { name: 'heic-to-jpg', path: '/heic-to-jpg', load: () => import('@/pages/guides/HeicToJpg.vue'), file: 'HeicToJpg' },
  { name: 'png-to-webp', path: '/png-to-webp', load: () => import('@/pages/guides/PngToWebp.vue'), file: 'PngToWebp' },
  { name: 'mov-to-mp4', path: '/mov-to-mp4', load: () => import('@/pages/guides/MovToMp4.vue'), file: 'MovToMp4' }
]
const NOT_FOUND: Load = () => import('@/pages/NotFound.vue')

/* Pages that are mostly writing are translated as whole pages; the app's words come from the messages. */
const TRANSLATED = import.meta.glob<RouteComponent>('../pages/locales/*/*.vue')
function pageIn(code: Locale, file: string | undefined, fallback: Load): Load {
  return (file && (TRANSLATED[`../pages/locales/${code}/${file}.vue`] as Load | undefined)) || fallback
}

const routes: RouteRecordRaw[] = []
for (const code of LOCALES) {
  const prefix = code === 'en' ? '' : `/${code}`
  for (const page of PAGES) {
    routes.push({
      path: prefix + (page.path === '/' && prefix ? '' : page.path),
      name: code === 'en' ? page.name : `${code}-${page.name}`,
      component: pageIn(code, page.file, page.load),
      meta: { seoKey: page.name, locale: code, mode: page.mode ?? 'images' }
    })
  }
}
for (const code of LOCALES.filter(c => c !== 'en')) {
  routes.push({
    path: `/${code}/:missing(.*)*`,
    name: `${code}-not-found`,
    component: pageIn(code, 'NotFound', NOT_FOUND),
    meta: { seoKey: 'not-found', locale: code }
  })
}
routes.push({ path: '/:missing(.*)*', name: 'not-found', component: NOT_FOUND, meta: { seoKey: 'not-found', locale: 'en' } })

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes
})

/* The language is set before the page renders, so it draws in the right words the first time. */
router.beforeEach((to) => {
  const code = (to.meta.locale as Locale | undefined) ?? 'en'
  locale.value = code
  document.documentElement.lang = LOCALE_TAGS[code]
})

router.afterEach((to) => {
  applyRouteSeo(to)
})

export default router
