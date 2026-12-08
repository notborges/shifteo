import { ref } from 'vue'

type Theme = 'light' | 'dark'
const KEY = 'shifteo:theme'

function systemTheme(): Theme {
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function saved(): Theme | null {
  try {
    const value = localStorage.getItem(KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null
  }
}

/** The theme in use. Follows the system until someone picks one. */
export const theme = ref<Theme>(saved() ?? systemTheme())

export function toggleTheme() {
  theme.value = theme.value === 'dark' ? 'light' : 'dark'
  document.documentElement.dataset.theme = theme.value
  try {
    localStorage.setItem(KEY, theme.value)
  } catch {
    // Storage can be blocked; the choice then lasts for this visit.
  }
}

if (typeof matchMedia !== 'undefined') {
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
    if (!saved()) theme.value = systemTheme()
  })
}
