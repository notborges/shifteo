import { computed, ref } from 'vue'
import en, { type Messages } from './en'
import pt from './pt'
import es from './es'

/*
 * The page's language comes from its address: /pt/… is Brazilian Portuguese, /es/… is Spanish,
 * and anything else is English. Components read words through `t`, which follows the language.
 */

export const LOCALES = ['en', 'pt', 'es'] as const
export type Locale = (typeof LOCALES)[number]

/** What each language is called in itself, for the switcher. */
export const LOCALE_NAMES: Record<Locale, string> = { en: 'English', pt: 'Português', es: 'Español' }
/** The full tag, for `lang`, hreflang and number formats. */
export const LOCALE_TAGS: Record<Locale, string> = { en: 'en', pt: 'pt-BR', es: 'es' }

const MESSAGES: Record<Locale, Messages> = { en, pt, es }

export const locale = ref<Locale>('en')
const tag = computed(() => LOCALE_TAGS[locale.value])

export function isLocale(value: unknown): value is Locale {
  return typeof value === 'string' && (LOCALES as readonly string[]).includes(value)
}

/** The language a path is in: /pt/privacy → pt. */
export function localeOfPath(path: string): Locale {
  const first = path.split('/')[1]
  return isLocale(first) && first !== 'en' ? first : 'en'
}

/** The same page in another language: /privacy → /pt/privacy, /pt → /. */
export function localizePath(path: string, to: Locale): string {
  const bare = stripLocale(path)
  if (to === 'en') return bare
  return bare === '/' ? `/${to}` : `/${to}${bare}`
}

/** The path without its language: /pt/privacy → /privacy, /pt → /. */
export function stripLocale(path: string): string {
  const from = localeOfPath(path)
  if (from === 'en') return path || '/'
  const rest = path.slice(from.length + 1)
  return rest.startsWith('/') ? rest : `/${rest}`
}

/** Where a chosen language is kept, so the home page opens in it next time. Read before the app loads, in index.html. */
export const LOCALE_KEY = 'shifteo:locale'

export function rememberLocale(code: Locale) {
  try {
    localStorage.setItem(LOCALE_KEY, code)
  } catch {
    // Private windows may refuse; the address still says the language.
  }
}

/** A link inside the site, in the current language. */
export function href(path: string): string {
  return localizePath(path, locale.value)
}

/** Every key of the messages, written as dotted paths: 'format.webp.hint'. */
type Leaves<T, P extends string = ''> = {
  [K in keyof T & string]: T[K] extends string
    ? `${P}${K}`
    : T[K] extends { one: string; other: string }
      ? `${P}${K}`
      : Leaves<T[K], `${P}${K}.`>
}[keyof T & string]
export type MessageKey = Leaves<Messages>

type Params = Record<string, string | number>

function lookup(messages: unknown, key: string): unknown {
  return key.split('.').reduce<unknown>((node, part) => (node as Record<string, unknown> | undefined)?.[part], messages)
}

const plurals = new Map<string, Intl.PluralRules>()
function pluralOf(n: number): Intl.LDMLPluralRule {
  let rules = plurals.get(tag.value)
  if (!rules) plurals.set(tag.value, (rules = new Intl.PluralRules(tag.value)))
  return rules.select(n)
}

/**
 * The words for `key` in the current language, with `{name}` filled from `params`.
 * A message with `one` and `other` forms picks one by `params.n`.
 */
export function t(key: MessageKey, params?: Params): string {
  let message = lookup(MESSAGES[locale.value], key) ?? lookup(en, key)
  if (message && typeof message === 'object') {
    const forms = message as Record<string, string>
    const n = Number(params?.n ?? 0)
    message = forms[pluralOf(n)] ?? forms.other
  }
  if (typeof message !== 'string') return key
  return params ? message.replace(/\{(\w+)\}/g, (all, name: string) => (name in params ? String(params[name]) : all)) : message
}

/** A number written the local way: 2.27 in English, 2,27 in Portuguese and Spanish. */
export function formatNumber(value: number, digits = 0): string {
  return value.toLocaleString(tag.value, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false })
}
