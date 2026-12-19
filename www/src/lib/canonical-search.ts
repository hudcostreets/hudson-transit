import { canonicalSectionSearch } from './sections'

/** Older links' params as current ones, applied before anything reads the URL (and by the Worker, for unfurls):
 *  - `?p=hourly` → `?p=h`: sections by code;
 *  - `?y=b` → `?v=b`: `/`'s chart view moved to `v`, freeing `y` for the year;
 *  - `?yr=2019` → `?y=2019`: the page year.
 *  Views are letters and years digits, so an old `?y=` is unambiguous. DOM-free (the Worker imports it). */
export function canonicalSearch(search: string): string {
  return canonicalSectionSearch(search)
    .replace(/([?&])y=([a-z])/i, '$1v=$2')
    .replace(/([?&])yr=/, '$1y=')
}
