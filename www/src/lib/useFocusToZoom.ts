import { type RefObject, useEffect, useState } from 'react'
import type { Map } from 'maplibre-gl'
import { focusToZoom } from './focusToZoom'

/**
 * `focusToZoom` for a react-map-gl map, given once loaded, and its frame. Returns whether it's focused.
 * @param free The map takes every scroll anyway (in a CSS fullscreen, say): no hint, no ⌘
 */
export function useFocusToZoom(map: Map | null, root: RefObject<HTMLElement | null>, free = false): boolean {
  const [focused, setFocused] = useState(false)
  useEffect(() => map && root.current ? focusToZoom(map, root.current, setFocused) : undefined, [map, root])
  useEffect(() => {
    if (!map) return
    if (free || focused) map.cooperativeGestures.disable()
    else map.cooperativeGestures.enable()
  }, [map, free, focused])
  return focused
}
