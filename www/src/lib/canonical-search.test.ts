import { describe, expect, it } from 'vitest'
import { canonicalSearch } from './canonical-search'

describe('canonicalSearch', () => {
  it('moves `/`\'s old view param `y` to `v`', () => {
    expect(canonicalSearch('?y=n&d=nynj')).toEqual('?v=n&d=nynj')
    expect(canonicalSearch('?d=nynj&y=p')).toEqual('?d=nynj&v=p')
  })

  it('renames the old year param `yr` to `y`', () => {
    expect(canonicalSearch('?p=h&yr=2019')).toEqual('?p=h&y=2019')
    expect(canonicalSearch('?y=c&yr=2020')).toEqual('?v=c&y=2020')
  })

  it('leaves current params alone', () => {
    expect(canonicalSearch('?v=b&y=2019&p=h')).toEqual('?v=b&y=2019&p=h')
    expect(canonicalSearch('?hy=2019&yy=b')).toEqual('?hy=2019&yy=b')
    expect(canonicalSearch('')).toEqual('')
  })

  it('canonicalizes sections too', () => {
    expect(canonicalSearch('?p=hourly&yr=2019')).toEqual('?p=h&y=2019')
  })
})
