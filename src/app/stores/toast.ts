import { defineStore } from 'pinia'

export type ToastType = 'success' | 'error'

export interface Toast {
  id: number
  type: ToastType
  title: string
  message?: string
}

/** How long a toast stays; errors stay longer, so there's time to read them. */
const DURATION_MS: Record<ToastType, number> = { success: 4000, error: 6000 }

let nextId = 0

export const useToastStore = defineStore('toast', {
  state: () => ({
    toasts: [] as Toast[]
  }),

  actions: {
    add(type: ToastType, title: string, message?: string) {
      const id = nextId++
      this.toasts.push({ id, type, title, message })
      setTimeout(() => this.remove(id), DURATION_MS[type])
    },

    remove(id: number) {
      const index = this.toasts.findIndex(t => t.id === id)
      if (index !== -1) this.toasts.splice(index, 1)
    },

    success(title: string, message?: string) {
      this.add('success', title, message)
    },

    error(title: string, message?: string) {
      this.add('error', title, message)
    }
  }
})
