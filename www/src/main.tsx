import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { canonicalSearch } from './lib/canonical-search'

// Older links' params (`?p=hourly`, `?yr=`, `/`'s view as `?y=`) as current ones, before anything reads the URL
{
  const search = canonicalSearch(location.search)
  if (search !== location.search) history.replaceState(history.state, '', `${location.pathname}${search}${location.hash}`)
}

// A lazy chunk that won't load means a deploy replaced this build (a tab left open across it, or a load inside the
// seconds the deploy takes to reach the edges): reload into the new one, at most once a minute so a broken deploy
// can't loop.
window.addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('preload-reload') ?? 0)
  if (Date.now() - last < 60_000) return
  sessionStorage.setItem('preload-reload', String(Date.now()))
  location.reload()
})

// `/files/*` is its own chunk: `App` statically imports the full dataset
// (~18MB), which the file browser doesn't need.
const Page = location.pathname.startsWith('/files')
  ? lazy(() => import('./FilesPage.tsx'))
  : lazy(() => import('./App.tsx'))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense>
      <Page />
    </Suspense>
  </StrictMode>,
)
