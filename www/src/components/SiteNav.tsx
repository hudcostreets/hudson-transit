import { useCallback, useEffect } from 'react'
import { useActions } from 'use-kbd'
import { useUrlState } from 'use-prms'
import { jumpToSection } from 'use-prms/sections'
import { toggleControlStyle } from '../lib/control-style'
import { PAGES, type Page } from '../lib/pages'
import { PAGE_SECTIONS } from '../lib/sections'
import { THEMES, themeParam } from '../lib/theme'
import { THEME_PARAM } from '../lib/param-docs'

/** Page links keep the theme (`?T=`) */
function pageHref(href: string): string {
  const t = new URLSearchParams(location.search).get('T')
  return t ? `${href}?T=${t}` : href
}

export function SiteHeader({ page }: { page: Page }) {
  return (
    <header className="site-header">
      <a className="brand" href={pageHref('/')}>Hub Bound Travel</a>
      <nav className="pages">
        {PAGES.map(p => p.page === page
          ? <span key={p.page} aria-current="page">{p.label}</span>
          : <a key={p.page} href={pageHref(p.href)}>{p.label}</a>)}
      </nav>
    </header>
  )
}

/** Site-wide keyboard / omnibar actions (page navigation, jumping to `page`'s sections, theme), and the theme's
 *  `<html data-theme>`. */
export function SiteActions({ page }: { page: Page }) {
  const [theme, setTheme] = useUrlState('T', themeParam, { describe: THEME_PARAM })
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
  }, [theme])
  const cycleTheme = useCallback(() => {
    setTheme(THEMES[(THEMES.indexOf(theme) + 1) % THEMES.length])
  }, [theme, setTheme])
  useActions({
    ...Object.fromEntries(PAGES.map(p => [`page:${p.page}`, {
      label: `Go to ${p.label}`,
      group: 'Pages',
      keywords: p.keywords,
      defaultBindings: [`g ${p.key}`],
      handler: () => location.assign(pageHref(p.href)),
    }])),
    ...Object.fromEntries(PAGE_SECTIONS[page].map((s, i) => [`section:${s.id}`, {
      label: `Jump to ${s.title}`,
      group: 'Sections',
      keywords: [s.id, 'section', 'plot', 'jump', 'scroll'],
      defaultBindings: [`p ${i + 1}`],
      handler: () => jumpToSection(s.id),
    }])),
    'theme:cycle': { label: 'Cycle theme', group: 'Controls', defaultBindings: ['shift+t'], handler: cycleTheme },
    'controls:style': {
      label: 'Buttons: icons / text', group: 'Controls', keywords: ['icons', 'text', 'labels', 'buttons'],
      defaultBindings: ['shift+i'], handler: toggleControlStyle,
    },
  })
  return null
}
