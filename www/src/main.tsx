import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import { canonicalSectionSearch } from './lib/sections'

// Older links name their section by id (`?p=hourly`): show its code (`?p=h`) before anything reads the URL
{
  const search = canonicalSectionSearch(location.search)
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
