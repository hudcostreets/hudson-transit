import { BrowserRouter } from 'react-router-dom'
import { FileTree, type ViewerEntry } from '@rdub/file-tree/react'
import { renderJsonTree } from '@rdub/file-tree/renderers/json'
import { HttpStore } from '@rdub/file-tree/stores/http'
import { useUrlPersistedState } from '@rdub/file-tree/url-state'
import { SiteHeader } from './components/SiteNav'
import './App.scss'

// Served by the `hbt-www` Worker from the HCCS R2 bucket `hbt` (`worker/index.ts`).
const store = HttpStore('/api/files', { describe: 'r2://hbt/' })

/** Tables for `data/*.parquet`, and PDFs drawn by pdf.js (so the reports open on phones too). Each loads when a file
 *  of its kind is first opened. */
const VIEWERS: readonly ViewerEntry<never>[] = [
  { id: 'parquet', match: ({ ext }) => ext === 'parquet', load: () => import('@rdub/file-tree/renderers/parquet') },
  { id: 'pdf', match: ({ ext }) => ext === 'pdf', load: () => import('@rdub/file-tree/renderers/pdf') },
]

const ORIGIN = 'https://hbt.hccs.dev'

export default function FilesPage() {
  return (
    <BrowserRouter>
      <div className="files-page">
        <SiteHeader page="files" />
        <p className="files-intro">
          Source reports and extracted data.{' '}
          <code>raw/</code> mirrors the <a href="https://www.nymtc.org/hub-bound-travel">NYMTC Hub Bound Travel</a> PDFs
          and Excel appendices (2014&ndash;2024); <code>data/</code> is what this site's charts are built from, as JSON
          and as Parquet (open one for a table).
        </p>
        <details className="files-usage">
          <summary>Reading the data from code</summary>
          <p>Each file downloads from <code>{ORIGIN}/api/files/get?path=&lt;path&gt;</code>, e.g. with DuckDB:</p>
          <pre>{`SELECT year, sum(persons) AS leaving
FROM '${ORIGIN}/api/files/get?path=data/reverse.parquet'
WHERE "group" = 'sector'
GROUP BY year ORDER BY year`}</pre>
          <p>or pandas (which needs a <code>User-Agent</code> header to get past Cloudflare):</p>
          <pre>{`import pandas as pd
df = pd.read_parquet(
    '${ORIGIN}/api/files/get?path=data/reverse.parquet',
    storage_options={'User-Agent': 'pandas'},
)`}</pre>
        </details>
        <FileTree
          store={store}
          routeBase="/files"
          title="Files"
          viewers={VIEWERS}
          jsonRenderer={renderJsonTree}
          usePersistedState={useUrlPersistedState}
        />
      </div>
    </BrowserRouter>
  )
}
