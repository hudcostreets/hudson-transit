export type Page = 'index' | 'nyc' | 'history' | 'files'

export const PAGES: { page: Page, href: string, label: string, key: string, keywords: string[] }[] = [
  { page: 'index', href: '/', label: 'NJ crossings', key: 'j', keywords: ['new jersey', 'hudson', 'path', 'map', 'home'] },
  { page: 'nyc', href: '/nyc', label: 'All sectors', key: 's', keywords: ['nyc', 'brooklyn', 'queens', '60th', 'hourly', 'mode share'] },
  { page: 'history', href: '/history', label: 'History', key: 'h', keywords: ['1932', 'jobs', 'crowding', 'room per rider', 'long run'] },
  { page: 'files', href: '/files', label: 'Data', key: 'f', keywords: ['files', 'download', 'json', 'xlsx', 'pdf', 'reports'] },
]

export function pageOf(pathname: string): Page {
  return /^\/nyc\/?$/.test(pathname) ? 'nyc'
    : /^\/history\/?$/.test(pathname) ? 'history'
    : pathname.startsWith('/files') ? 'files'
    : 'index'
}

/** Page links keep the theme (`?T=`) */
export function pageHref(href: string): string {
  const t = new URLSearchParams(location.search).get('T')
  return t ? `${href}?T=${t}` : href
}
