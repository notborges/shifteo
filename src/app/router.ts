import { createRouter, createWebHistory, type RouteRecordRaw } from 'vue-router'
import { applyRouteSeo } from '@/app/seo'

const routes: RouteRecordRaw[] = [
  {
    path: '/',
    name: 'home',
    component: () => import('@/pages/Home.vue'),
    meta: { seoKey: 'home' }
  },
  {
    path: '/licenses',
    name: 'licenses',
    component: () => import('@/pages/Licenses.vue'),
    meta: { seoKey: 'licenses' }
  },
  {
    path: '/privacy',
    name: 'privacy',
    component: () => import('@/pages/Privacy.vue'),
    meta: { seoKey: 'privacy' }
  },
  {
    path: '/guides',
    name: 'guides',
    component: () => import('@/pages/guides/Guides.vue'),
    meta: { seoKey: 'guides' }
  },
  {
    path: '/heic-to-jpg',
    name: 'heic-to-jpg',
    component: () => import('@/pages/guides/HeicToJpg.vue'),
    meta: { seoKey: 'heic-to-jpg' }
  },
  {
    path: '/png-to-webp',
    name: 'png-to-webp',
    component: () => import('@/pages/guides/PngToWebp.vue'),
    meta: { seoKey: 'png-to-webp' }
  },
  {
    path: '/:missing(.*)*',
    name: 'not-found',
    component: () => import('@/pages/NotFound.vue'),
    meta: { seoKey: 'not-found' }
  }
]

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes
})

router.afterEach((to) => {
  applyRouteSeo(to)
})

export default router
