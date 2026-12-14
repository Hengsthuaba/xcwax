import { describe, expect, it } from 'vitest'
import { resolveBasePath } from './base-path'

describe('resolveBasePath', () => {
  it.each([
    [undefined, '/'],
    ['', '/'],
    ['/', '/'],
    ['xcwax', '/xcwax/'],
    ['/xcwax', '/xcwax/'],
    ['/xcwax/', '/xcwax/'],
    ['  /xcwax//  ', '/xcwax/'],
  ])('%j → %s', (raw, expected) => {
    expect(resolveBasePath(raw)).toBe(expected)
  })
})
