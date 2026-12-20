/**
 * Click (or tap) a map to use it; until then, scrolling passes over it and moves the page. Any MapLibre map, however
 * it's rendered; nothing here is specific to this site.
 *
 * MapLibre's own "cooperative gestures" do the blocking: while they're on, zooming takes ⌘/ctrl + scroll or a trackpad
 * pinch, and panning by touch takes two fingers. This turns them off when the map is focused.
 */
import type { Map } from 'maplibre-gl'

/** Scroll this far with the map focused (so from outside it), and the map lets go */
const RELEASE_PX = 60

const CLICK = 'Click the map to zoom by scrolling'

/** Spread into the map's constructor options */
export const FOCUS_TO_ZOOM = {
  cooperativeGestures: true,
  locale: {
    'CooperativeGesturesHandler.WindowsHelpText': CLICK,
    'CooperativeGesturesHandler.MacHelpText': CLICK,
    'CooperativeGesturesHandler.MobileHelpText': 'Tap the map to move it with one finger',
  },
}

/**
 * Focus `map` on a press anywhere in `root`. Let go on a press outside it, or once the page has scrolled on, so that the
 * map never catches a page scroll it was focused for earlier.
 * @param root The map's frame, including anything drawn over the map, like a popup
 * @param onChange Called with whether the map is focused, to show it
 * @returns A function that stops this; call it before removing the map
 */
export function focusToZoom(map: Map, root: HTMLElement, onChange: (focused: boolean) => void): () => void {
  let focused = false
  let scrollY = 0
  const set = (next: boolean) => {
    if (next) scrollY = window.scrollY
    if (next === focused) return
    focused = next
    // In fullscreen, `FullscreenControl` has them off already, and restores what it found on the way out
    if (focused) map.cooperativeGestures.disable()
    else if (!document.fullscreenElement) map.cooperativeGestures.enable()
    onChange(focused)
  }
  // Touch scrolls don't send `mousedown`; taps do
  const onPress = (e: MouseEvent) => set(root.contains(e.target as Node))
  const onScroll = () => { if (focused && !document.fullscreenElement && Math.abs(window.scrollY - scrollY) > RELEASE_PX) set(false) }
  // Capture: the map stops some presses from bubbling
  document.addEventListener('mousedown', onPress, true)
  window.addEventListener('scroll', onScroll, { passive: true })
  return () => {
    document.removeEventListener('mousedown', onPress, true)
    window.removeEventListener('scroll', onScroll)
  }
}
