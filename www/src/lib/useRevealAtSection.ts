import { useEffect } from 'react'
import type { Page } from './pages'
import { PAGE_SECTION_IDS, SECTION_KEY, sectionId } from './sections'

/** `index.html` hides the page while a deep link (`?p=<code>` or `#<id>`) is pending, so the page top doesn't flash
 *  before the scroll spy lands on the section. Reveal a frame after the section mounts (the spy scrolls to it as it
 *  does), at once if the link names none of `page`'s sections, or after 5s. As path's
 *  (`www/src/useRevealAtSection.ts`, from crashes). */
export function useRevealAtSection(page: Page) {
  useEffect(() => {
    const root = document.documentElement
    if (root.style.visibility !== 'hidden') return
    const param = new URLSearchParams(window.location.search).get(SECTION_KEY)
    const id = param !== null ? sectionId(param) : window.location.hash.slice(1)
    let done = false
    const reveal = () => {
      if (done) return
      done = true
      observer.disconnect()
      window.clearTimeout(timer)
      requestAnimationFrame(() => { root.style.visibility = '' })
    }
    const observer = new MutationObserver(() => { if (document.getElementById(id)) reveal() })
    const timer = window.setTimeout(reveal, 5000)
    if (!PAGE_SECTION_IDS[page].includes(id) || document.getElementById(id)) reveal()
    else observer.observe(document.body, { childList: true, subtree: true })
    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [page])
}
