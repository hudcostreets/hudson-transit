import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { bootSessionLog, rootErrorHandlers } from '@open-athena/auth/session-log/client'
import 'tk-multi-select/style.css'
import 'tk-toggle/style.css'
import 'tk-tooltip/style.css'
import './index.css'
import { ErrorBoundary } from './components/ErrorBoundary'
import { canonicalSearch } from './lib/canonical-search'

declare global {
  interface Window {
    /** e2e: log this automated session (`e2e/telemetry.spec.ts`); others aren't */
    sessionLogInTests?: boolean
  }
}

// Visits and client errors, to the Worker's `/api/session-log` (`@open-athena/auth/public-site`): production builds only
// (Vite's dev server proxies `/api` to production), and not automated browsers (CI's smoke tests and screenshots)
if (import.meta.env.PROD && (!navigator.webdriver || window.sessionLogInTests)) {
  void bootSessionLog({ build: import.meta.env.VITE_BUILD })
}

// Older links' params (`?p=hourly`, `?yr=`, `/`'s view as `?y=`) as current ones, before anything reads the URL
{
  const search = canonicalSearch(location.search)
  if (search !== location.search) history.replaceState(history.state, '', `${location.pathname}${search}${location.hash}`)
}

// A lazy chunk that won't load means a deploy replaced this build: a tab left open across it, or a load in the minute
// or so a deploy takes to reach every machine at the edge, when a request can still land on one serving the old build.
// Reload into the new one, and while chunks keep failing, again after 2, 4, 8, 16 and 32s; then stop, so a broken
// deploy can't loop. Five quiet minutes start the count over.
const RELOADS = 'preload-reloads'
let reloading = false
window.addEventListener('vite:preloadError', () => {
  if (reloading) return
  const { n, t } = JSON.parse(sessionStorage.getItem(RELOADS) ?? '{"n":0,"t":0}') as { n: number, t: number }
  const tries = Date.now() - t > 300_000 ? 0 : n
  if (tries > 5) return
  reloading = true
  sessionStorage.setItem(RELOADS, JSON.stringify({ n: tries + 1, t: Date.now() }))
  setTimeout(() => location.reload(), tries && 1000 * 2 ** tries)
})

// `/files/*` is its own chunk: `App` statically imports the full dataset
// (~18MB), which the file browser doesn't need.
const Page = location.pathname.startsWith('/files')
  ? lazy(() => import('./FilesPage.tsx'))
  : lazy(() => import('./App.tsx'))

// Each section has its own boundary (`components/Section.tsx`); this one catches the rest (header, footer, controls)
createRoot(document.getElementById('root')!, rootErrorHandlers()).render(
  <StrictMode>
    <ErrorBoundary fallback={error => (
      <div className="page-error" role="alert">
        <p>This page couldn&rsquo;t be drawn. <a href={location.href}>Reload</a></p>
        <code>{error.message}</code>
      </div>
    )}>
      <Suspense>
        <Page />
      </Suspense>
    </ErrorBoundary>
  </StrictMode>,
)
