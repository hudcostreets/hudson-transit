import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { canonicalSearch } from './lib/canonical-search'

// Older links' params (`?p=hourly`, `?yr=`, `/`'s view as `?y=`) as current ones, before anything reads the URL
{
  const search = canonicalSearch(location.search)
  if (search !== location.search) history.replaceState(history.state, '', `${location.pathname}${search}${location.hash}`)
}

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
