import { describe, expect, it } from 'vitest'
import { formatArea, formatLength, parseLength } from './units'

describe('parseLength', () => {
  it.each([
    ['2.4 m', 2.4],
    ['2.4m', 2.4],
    ['240 cm', 2.4],
    ['240cm', 2.4],
    ['2400 mm', 2.4],
    ['2,4 m', 2.4],
    ['  3  ', 3],
    ['0.5', 0.5],
    ['1 m 20 cm', 1.2],
    ['1m20', 1.2],
    ['-0.3 m', -0.3],
    ['15 CM', 0.15]
  ])('parses %j as %d m', (input, metres) => {
    expect(parseLength(input)).toBeCloseTo(metres, 9)
  })

  it.each(['', 'abc', '2 ft', 'm', '1..2 m', '1 m 2 m'])('rejects %j', (input) => {
    expect(parseLength(input)).toBeNull()
  })
})

describe('formatLength', () => {
  it('uses cm below 1 m', () => {
    expect(formatLength(0.45)).toBe('45 cm')
    expect(formatLength(0.025)).toBe('2.5 cm')
  })

  it('uses m with 2 decimals from 1 m', () => {
    expect(formatLength(1)).toBe('1.00 m')
    expect(formatLength(2.4)).toBe('2.40 m')
    expect(formatLength(12.345)).toBe('12.35 m')
  })

  it('handles zero and negatives', () => {
    expect(formatLength(0)).toBe('0 cm')
    expect(formatLength(-1.5)).toBe('-1.50 m')
  })
})

describe('formatArea', () => {
  it('formats square metres', () => {
    expect(formatArea(12.5)).toBe('12.50 m²')
    expect(formatArea(0.25)).toBe('0.25 m²')
  })
})
