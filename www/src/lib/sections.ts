/** Each page's sections (`<section id>`s, in page order), with titles for link unfurls. DOM-free: the Worker imports
 *  it too. As path's `www/src/sections.ts`.
 *
 *  The scroll spy (`useSectionSpy`, param mode) names the section in view as `?p=<code>` ("plot"; `SECTION_CODES`),
 *  which, unlike a `#fragment`, reaches the server, so a link to a plot can unfurl with that plot's title. `?s=` is
 *  taken (`/`'s color scheme). */
import type { Page } from './pages'

export const SECTION_KEY = 'p'

export interface Section<Id extends string = string> {
  id: Id
  /** In `?p=`; unique across pages, so one table decodes any page's. */
  code: string
  title: string
}

const SECTIONS_OF = {
  index: [
    { id: 'map', code: 'm', title: 'NJ→NY crossings, mapped' },
    { id: 'chart', code: 'c', title: 'NJ→NY crossings by mode and year' },
  ],
  nyc: [
    { id: 'nyc-bubble', code: 'b', title: 'CBD-bound persons by mode' },
    { id: 'nyc-flow-map', code: 'f', title: 'NYC-wide CBD flows' },
    { id: 'hourly', code: 'h', title: 'Persons entering the CBD by hour' },
    { id: 'mode-share', code: 'd', title: 'Daily persons entering the CBD by mode' },
    { id: 'sectors', code: 's', title: 'Motor vehicles entering the CBD by sector' },
    { id: 'peak', code: 'k', title: 'Peak accumulation in the Manhattan Hub' },
  ],
  history: [
    { id: 'history', code: 't', title: 'People entering the Hub, 1932–2024' },
    { id: 'jobs', code: 'j', title: 'Jobs vs. people entering the Hub' },
    { id: 'reverse', code: 'o', title: 'Leaving the Hub in the morning peak' },
    { id: 'crowding', code: 'r', title: 'Room per rider' },
  ],
  files: [],
} as const satisfies Record<Page, readonly Section[]>

/** Every page's section ids: `App`'s table of what each section draws is keyed by them, so it can't miss one. */
export type SectionId = (typeof SECTIONS_OF)[Page][number]['id']

export const PAGE_SECTIONS: Record<Page, readonly Section<SectionId>[]> = SECTIONS_OF

const SECTIONS = Object.values(PAGE_SECTIONS).flat()
const BY_ID = new Map<string, Section>(SECTIONS.map(s => [s.id, s]))
const BY_CODE = new Map(SECTIONS.map(s => [s.code, s]))

/** A page's section ids, for the spy (one array per page, so it binds once). */
export const PAGE_SECTION_IDS: Record<Page, readonly string[]> = {
  index: PAGE_SECTIONS.index.map(s => s.id),
  nyc: PAGE_SECTIONS.nyc.map(s => s.id),
  history: PAGE_SECTIONS.history.map(s => s.id),
  files: [],
}

/** Section titles by id, for the spy's reflection entry (`?p=f` → "NYC-wide CBD flows"). */
export const SECTION_TITLES: Record<string, string> = Object.fromEntries(SECTIONS.map(s => [s.id, s.title]))

/** A section's `?p=` value. */
export function sectionCode(id: string): string {
  return BY_ID.get(id)?.code ?? id
}

/** The section a `?p=` value names: a code, or an id (`?p=hourly`, which the spy rewrites to `?p=h`). */
export function sectionId(value: string): string {
  return BY_CODE.get(value)?.id ?? value
}

/** The section a `?p=` value names on `page`, if it's one of that page's. */
export function pageSection(page: Page, value: string | null): Section | undefined {
  if (value === null) return undefined
  const id = sectionId(value)
  return PAGE_SECTIONS[page].find(s => s.id === id)
}

/** `search` with its `?p=` value as a code (`?p=hourly` → `?p=h`), the rest untouched. */
export function canonicalSectionSearch(search: string): string {
  return search.replace(
    new RegExp(`([?&]${SECTION_KEY}=)([^&#]*)`),
    (_, key: string, value: string) => key + encodeURIComponent(sectionCode(decodeURIComponent(value))),
  )
}
