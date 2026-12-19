import { describe, expect, it } from 'vitest'
import { canonicalSectionSearch, PAGE_SECTIONS, pageSection, sectionCode, sectionId } from './sections'

describe('sections', () => {
  it('codes are unique across pages', () => {
    const codes = Object.values(PAGE_SECTIONS).flat().map(s => s.code)
    expect(codes.length).toEqual(new Set(codes).size)
  })

  it('maps ids to codes and back; unknown values pass through', () => {
    expect(['hourly', 'crowding', 'nope'].map(sectionCode)).toEqual(['h', 'r', 'nope'])
    expect(['h', 'r', 'hourly', 'nope'].map(sectionId)).toEqual(['hourly', 'crowding', 'hourly', 'nope'])
  })

  it('finds a section only on its own page', () => {
    expect(pageSection('nyc', 'h')?.id).toEqual('hourly')
    expect(pageSection('history', 'h')).toEqual(undefined)
    expect(pageSection('nyc', null)).toEqual(undefined)
  })

  it('canonicalizes `?p=` to codes, leaving other params', () => {
    expect(canonicalSectionSearch('?yr=2019&p=hourly&hm=l')).toEqual('?yr=2019&p=h&hm=l')
    expect(canonicalSectionSearch('?p=h')).toEqual('?p=h')
    expect(canonicalSectionSearch('?pv=p')).toEqual('?pv=p')
  })
})
