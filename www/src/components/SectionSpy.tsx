import { type SectionMode, useSectionSpy } from 'use-prms/sections'
import type { Page } from '../lib/pages'
import { PAGE_SECTION_IDS, SECTION_KEY, SECTION_TITLES, sectionCode, sectionId } from '../lib/sections'
import { useRevealAtSection } from '../lib/useRevealAtSection'

const SECTION_MODE: SectionMode = { kind: 'param', key: SECTION_KEY, encode: sectionCode, decode: sectionId }
const DESCRIBE = { description: 'The plot in view, kept current as you scroll; a link with it opens at that plot' }

/** Effect-only: lands a deep link (`?p=h`, or `?p=hourly` / `#hourly`, which become `?p=h`) on its section, and names
 *  the section in view in `?p=` as the reader scrolls (`lib/sections.ts`). */
export function SectionSpy({ page }: { page: Page }) {
  useSectionSpy({ sections: PAGE_SECTION_IDS[page], mode: SECTION_MODE, titles: SECTION_TITLES, describe: DESCRIBE })
  useRevealAtSection(page)
  return null
}
