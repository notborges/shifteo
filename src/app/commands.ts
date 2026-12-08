import { onBeforeUnmount } from 'vue'

/*
 * Commands, so keyboard shortcuts and buttons run the same code, and the one list of shortcuts
 * that both the key handler and the shortcuts sheet read.
 */

export type Command =
  | 'add' | 'step' | 'remove' | 'download-one' | 'copy' | 'download-all'
  | 'format' | 'quality'
  | 'rotate-left' | 'rotate-right' | 'flip-h' | 'flip-v' | 'crop' | 'adjust' | 'effects'
  | 'zoom' | 'shortcuts'

export function sendCommand(name: Command) {
  window.dispatchEvent(new CustomEvent<Command>('shifteo:command', { detail: name }))
}

/** Run `handler` for every command while the calling component is mounted. */
export function onCommand(handler: (name: Command) => void) {
  const listener = (event: Event) => handler((event as CustomEvent<Command>).detail)
  window.addEventListener('shifteo:command', listener)
  onBeforeUnmount(() => window.removeEventListener('shifteo:command', listener))
}

export const IS_MAC = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent)
/** The modifier key as people know it on this computer. */
export const MOD = IS_MAC ? '⌘' : 'Ctrl'

/** A modifier combination written as one key cap: ⌘S on a Mac, Ctrl+S elsewhere. */
export function chord(key: string): string {
  return IS_MAC ? `⌘${key}` : `Ctrl+${key}`
}

export interface Shortcut {
  group: 'Images' | 'Output' | 'Edit' | 'Compare'
  label: string
  /** As shown in the shortcuts sheet and tooltips. */
  keys: string[]
  /**
   * What pressing it runs. `step`, `format` and `quality` read the key for which way or which one.
   * Shortcuts without a command are handled where they happen (pasting, holding space).
   */
  command?: Command
  /** The `KeyboardEvent.key` values that trigger it. */
  match?: string[]
  /** Needs ⌘ (or Ctrl). */
  mod?: boolean
}

export const SHORTCUTS: Shortcut[] = [
  { group: 'Images', label: 'Add images', keys: ['O'], command: 'add', match: ['o', 'O'] },
  { group: 'Images', label: 'Paste an image', keys: [MOD, 'V'] },
  { group: 'Images', label: 'Previous or next image', keys: ['←', '→'], command: 'step', match: ['ArrowLeft', 'ArrowRight'] },
  { group: 'Images', label: 'Remove the selected image', keys: ['⌫'], command: 'remove', match: ['Backspace', 'Delete'] },
  { group: 'Images', label: 'Download this image', keys: ['D'], command: 'download-one', match: ['d'] },
  { group: 'Images', label: 'Copy this image', keys: [MOD, 'C'], command: 'copy', match: ['c', 'C'], mod: true },
  { group: 'Images', label: 'Download all', keys: [MOD, 'S'], command: 'download-all', match: ['s', 'S'], mod: true },
  { group: 'Output', label: 'Pick a format', keys: ['1', '–', '6'], command: 'format', match: ['1', '2', '3', '4', '5', '6'] },
  { group: 'Output', label: 'Lower or raise quality', keys: ['[', ']'], command: 'quality', match: ['[', ']'] },
  { group: 'Output', label: 'Fine quality steps', keys: ['⇧', 'drag'] },
  { group: 'Edit', label: 'Rotate right', keys: ['R'], command: 'rotate-right', match: ['r'] },
  { group: 'Edit', label: 'Rotate left', keys: ['⇧', 'R'], command: 'rotate-left', match: ['R'] },
  { group: 'Edit', label: 'Mirror', keys: ['H'], command: 'flip-h', match: ['h'] },
  { group: 'Edit', label: 'Flip upside down', keys: ['V'], command: 'flip-v', match: ['v'] },
  { group: 'Edit', label: 'Crop', keys: ['C'], command: 'crop', match: ['c', 'C'] },
  { group: 'Edit', label: 'Light and colour', keys: ['A'], command: 'adjust', match: ['a'] },
  { group: 'Edit', label: 'Effects', keys: ['E'], command: 'effects', match: ['e'] },
  { group: 'Compare', label: 'See the original', keys: ['Hold space'] },
  { group: 'Compare', label: 'Fit or actual pixels', keys: ['Z'], command: 'zoom', match: ['z', 'Z'] },
  { group: 'Compare', label: 'This list', keys: ['?'], command: 'shortcuts', match: ['?'] }
]

/** The shortcut a key press is for, if any. Alt is never part of one. */
export function shortcutFor(event: KeyboardEvent): Shortcut | null {
  if (event.altKey) return null
  const mod = event.metaKey || event.ctrlKey
  return SHORTCUTS.find(s => s.match?.includes(event.key) && !!s.mod === mod && !(s.mod && event.shiftKey)) ?? null
}
