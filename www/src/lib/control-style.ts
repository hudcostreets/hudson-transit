/**
 * Whether toggle buttons show icons (with tooltips naming them) or text: one site-wide preference, kept in
 * `localStorage` and switched from the speed dial or with Shift+I.
 */
import { useSyncExternalStore } from 'react'

export type ControlStyle = 'icons' | 'text'
export const CONTROL_STYLES: readonly ControlStyle[] = ['icons', 'text']

const KEY = 'hbt:control-style'
const subs = new Set<() => void>()

function read(): ControlStyle {
  try {
    return localStorage.getItem(KEY) === 'text' ? 'text' : 'icons'
  } catch {
    return 'icons'
  }
}
let style = typeof window === 'undefined' ? 'icons' : read()

export function setControlStyle(next: ControlStyle) {
  style = next
  try { localStorage.setItem(KEY, next) } catch { /* private mode: this page only */ }
  subs.forEach(f => f())
}

export const toggleControlStyle = () => setControlStyle(style === 'icons' ? 'text' : 'icons')

const subscribe = (f: () => void) => {
  subs.add(f)
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { style = read(); f() } }
  window.addEventListener('storage', onStorage)
  return () => { subs.delete(f); window.removeEventListener('storage', onStorage) }
}

export const useControlStyle = (): ControlStyle => useSyncExternalStore(subscribe, () => style, () => 'icons')
