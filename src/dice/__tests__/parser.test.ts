// src/dice/__tests__/parser.test.ts
import { describe, it, expect } from 'vitest'
import { parseDiceExpression, DiceGroup } from '../parser'

describe('parseDiceExpression', () => {
  it('parses simple die: d20', () => {
    const result = parseDiceExpression('d20')
    expect(result).toEqual({
      groups: [{ count: 1, sides: 20 }],
      modifier: 0,
    })
  })

  it('parses multiple dice: 3d6', () => {
    const result = parseDiceExpression('3d6')
    expect(result).toEqual({
      groups: [{ count: 3, sides: 6 }],
      modifier: 0,
    })
  })

  it('parses dice with positive modifier: 2d8+5', () => {
    const result = parseDiceExpression('2d8+5')
    expect(result).toEqual({
      groups: [{ count: 2, sides: 8 }],
      modifier: 5,
    })
  })

  it('parses dice with negative modifier: d20-2', () => {
    const result = parseDiceExpression('d20-2')
    expect(result).toEqual({
      groups: [{ count: 1, sides: 20 }],
      modifier: -2,
    })
  })

  it('parses keep highest: 2d20kh1', () => {
    const result = parseDiceExpression('2d20kh1')
    expect(result).toEqual({
      groups: [{ count: 2, sides: 20, keep: 'highest', keepCount: 1 }],
      modifier: 0,
    })
  })

  it('parses keep lowest: 2d20kl1', () => {
    const result = parseDiceExpression('2d20kl1')
    expect(result).toEqual({
      groups: [{ count: 2, sides: 20, keep: 'lowest', keepCount: 1 }],
      modifier: 0,
    })
  })

  it('parses drop lowest: 4d6dl1', () => {
    const result = parseDiceExpression('4d6dl1')
    expect(result).toEqual({
      groups: [{ count: 4, sides: 6, drop: 'lowest', dropCount: 1 }],
      modifier: 0,
    })
  })

  it('parses mixed dice: d8+d6+3', () => {
    const result = parseDiceExpression('d8+d6+3')
    expect(result).toEqual({
      groups: [{ count: 1, sides: 8 }, { count: 1, sides: 6 }],
      modifier: 3,
    })
  })

  it('parses d100', () => {
    const result = parseDiceExpression('d100')
    expect(result).toEqual({
      groups: [{ count: 1, sides: 100 }],
      modifier: 0,
    })
  })

  it('throws on invalid expression', () => {
    expect(() => parseDiceExpression('')).toThrow()
    expect(() => parseDiceExpression('abc')).toThrow()
  })
})
