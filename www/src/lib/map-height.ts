import { useCallback, useState } from 'react'

/**
 * A map's height in px: the one the reader last dragged it to (`MapResizeHandle`), kept in `localStorage` so it holds
 * across visits, else `fallback()`. Setting `null` forgets it, back to `fallback()`.
 */
export function useMapHeight(key: string, fallback: () => number) {
  const [stored, setStored] = useState<number | null>(() => {
    const n = parseInt(localStorage.getItem(key) ?? '')
    return Number.isFinite(n) ? n : null
  })
  const set = useCallback((h: number | null) => {
    setStored(h)
    if (h === null) localStorage.removeItem(key)
    else localStorage.setItem(key, String(h))
  }, [key])
  return [stored ?? fallback(), set] as const
}
