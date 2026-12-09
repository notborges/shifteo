import { onBeforeUnmount } from 'vue'
import { t } from '@/i18n'

/*
 * Commands, so keyboard shortcuts and buttons run the same code, and the one list of shortcuts
 * that both the key handler and the shortcuts sheet read.
 */

export type Command =
  | 'add' | 'step' | 'remove' | 'download-one' | 'copy' | 'download-all'
  | 'format' | 'quality'
  | 'rotate-left' | 'rotate-right' | 'flip-h' | 'flip-v' | 'crop' | 'adjust' | 'effects'
  | 'zoom' | 'shortcuts' | 'undo' | 'redo'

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
  /** Needs Shift as well as ⌘, like ⌘⇧Z. */
  shift?: boolean
}

export const SHORTCUTS: Shortcut[] = [
  { group: 'Edit', get label() { return t('shortcuts.undo') }, keys: [MOD, 'Z'], command: 'undo', match: ['z', 'Z'], mod: true },
  { group: 'Edit', get label() { return t('shortcuts.redo') }, keys: [MOD, '⇧', 'Z'], command: 'redo', match: ['z', 'Z'], mod: true, shift: true },
  { group: 'Images', get label() { return t('shortcuts.addImages') }, keys: ['O'], command: 'add', match: ['o', 'O'] },
  { group: 'Images', get label() { return t('shortcuts.pasteAnImage') }, keys: [MOD, 'V'] },
  { group: 'Images', get label() { return t('shortcuts.previousOrNextImage') }, keys: ['←', '→'], command: 'step', match: ['ArrowLeft', 'ArrowRight'] },
  { group: 'Images', get label() { return t('shortcuts.removeTheSelectedImage') }, keys: ['⌫'], command: 'remove', match: ['Backspace', 'Delete'] },
  { group: 'Images', get label() { return t('shortcuts.downloadThisImage') }, keys: ['D'], command: 'download-one', match: ['d'] },
  { group: 'Images', get label() { return t('shortcuts.copyThisImage') }, keys: [MOD, 'C'], command: 'copy', match: ['c', 'C'], mod: true },
  { group: 'Images', get label() { return t('shortcuts.downloadAll') }, keys: [MOD, 'S'], command: 'download-all', match: ['s', 'S'], mod: true },
  { group: 'Output', get label() { return t('shortcuts.pickAFormat') }, keys: ['1', '–', '6'], command: 'format', match: ['1', '2', '3', '4', '5', '6'] },
  { group: 'Output', get label() { return t('shortcuts.lowerOrRaiseQuality') }, keys: ['[', ']'], command: 'quality', match: ['[', ']'] },
  { group: 'Output', get label() { return t('shortcuts.fineQualitySteps') }, get keys() { return ['⇧', t('shortcuts.drag')] } },
  { group: 'Edit', get label() { return t('shortcuts.rotateRight') }, keys: ['R'], command: 'rotate-right', match: ['r'] },
  { group: 'Edit', get label() { return t('shortcuts.rotateLeft') }, keys: ['⇧', 'R'], command: 'rotate-left', match: ['R'] },
  { group: 'Edit', get label() { return t('shortcuts.mirror') }, keys: ['H'], command: 'flip-h', match: ['h'] },
  { group: 'Edit', get label() { return t('shortcuts.flipUpsideDown') }, keys: ['V'], command: 'flip-v', match: ['v'] },
  { group: 'Edit', get label() { return t('shortcuts.crop') }, keys: ['C'], command: 'crop', match: ['c', 'C'] },
  { group: 'Edit', get label() { return t('shortcuts.lightAndColour') }, keys: ['A'], command: 'adjust', match: ['a'] },
  { group: 'Edit', get label() { return t('shortcuts.effects') }, keys: ['E'], command: 'effects', match: ['e'] },
  { group: 'Compare', get label() { return t('shortcuts.seeTheOriginal') }, get keys() { return [t('shortcuts.holdSpace')] } },
  { group: 'Compare', get label() { return t('shortcuts.fitOrActualPixels') }, keys: ['Z'], command: 'zoom', match: ['z', 'Z'] },
  { group: 'Compare', get label() { return t('shortcuts.thisList') }, keys: ['?'], command: 'shortcuts', match: ['?'] }
]

/** The video page's keys, for the sheet. Its player handles them itself. */
export const VIDEO_SHORTCUTS: { group: 'Playback' | 'Trim' | 'Output' | 'Compare'; label: string; keys: string[] }[] = [
  { group: 'Playback', get label() { return t('shortcuts.playPause') }, keys: ['Space'] },
  { group: 'Playback', get label() { return t('shortcuts.stepFrame') }, keys: [',', '.'] },
  { group: 'Playback', get label() { return t('shortcuts.jump') }, keys: ['←', '→'] },
  { group: 'Playback', get label() { return t('shortcuts.jumpFar') }, keys: ['⇧', '←', '→'] },
  { group: 'Trim', get label() { return t('video.bar.markIn') }, keys: ['I'] },
  { group: 'Trim', get label() { return t('video.bar.markOut') }, keys: ['O'] },
  { group: 'Trim', get label() { return t('shortcuts.undo') }, keys: [MOD, 'Z'] },
  { group: 'Trim', get label() { return t('shortcuts.redo') }, keys: [MOD, '⇧', 'Z'] },
  { group: 'Output', get label() { return t('shortcuts.pickAFormat') }, keys: ['1', '2', '3'] },
  { group: 'Output', get label() { return t('shortcuts.lowerOrRaiseQuality') }, keys: ['[', ']'] },
  { group: 'Output', get label() { return t('shortcuts.exportVideo') }, keys: [MOD, 'S'] },
  { group: 'Compare', get label() { return t('shortcuts.fitOrActualPixels') }, keys: ['Z'] },
  { group: 'Compare', get label() { return t('shortcuts.thisList') }, keys: ['?'] }
]

/** The shortcut a key press is for, if any. Alt is never part of one. */
export function shortcutFor(event: KeyboardEvent): Shortcut | null {
  if (event.altKey) return null
  const mod = event.metaKey || event.ctrlKey
  return SHORTCUTS.find(s => s.match?.includes(event.key) && !!s.mod === mod && (!s.mod || !!s.shift === event.shiftKey)) ?? null
}
