import { useCallback, useEffect } from 'react'
import { useActions } from 'use-kbd'
import { useUrlState } from 'use-prms'
import { PAGES, pageHref, type Page } from '../lib/pages'
import { THEMES, themeParam } from '../lib/theme'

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

/** Site-wide keyboard / omnibar actions (page navigation, theme), and the theme's `<html data-theme>`. */
export function SiteActions() {
  const [theme, setTheme] = useUrlState('T', themeParam)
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
    'theme:cycle': { label: 'Cycle theme', group: 'Controls', defaultBindings: ['shift+t'], handler: cycleTheme },
  })
  return null
}
