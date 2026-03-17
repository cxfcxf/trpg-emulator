// src/dice/__tests__/roller.test.ts
import { describe, it, expect, vi } from 'vitest'
import { rollDice } from '../roller'
import type { ParsedDice } from '../parser'

describe('rollDice', () => {
  it('rolls a single d20 within range', () => {
    const parsed: ParsedDice = { groups: [{ count: 1, sides: 20 }], modifier: 0 }
    const result = rollDice(parsed)
    expect(result.rolls).toHaveLength(1)
    expect(result.rolls[0]).toHaveLength(1)
    expect(result.rolls[0][0]).toBeGreaterThanOrEqual(1)
    expect(result.rolls[0][0]).toBeLessThanOrEqual(20)
    expect(result.total).toBe(result.rolls[0][0])
  })

  it('applies positive modifier', () => {
    const parsed: ParsedDice = { groups: [{ count: 1, sides: 6 }], modifier: 3 }
    const result = rollDice(parsed)
    expect(result.modifier).toBe(3)
    expect(result.total).toBe(result.kept.reduce((a, b) => a + b, 0) + 3)
  })

  it('applies negative modifier', () => {
    const parsed: ParsedDice = { groups: [{ count: 1, sides: 20 }], modifier: -2 }
    const result = rollDice(parsed)
    expect(result.modifier).toBe(-2)
  })

  it('keeps highest from 2d20kh1', () => {
    const parsed: ParsedDice = {
      groups: [{ count: 2, sides: 20, keep: 'highest', keepCount: 1 }],
      modifier: 0,
    }
    const result = rollDice(parsed)
    expect(result.rolls[0]).toHaveLength(2)
    expect(result.kept).toHaveLength(1)
    expect(result.kept[0]).toBe(Math.max(...result.rolls[0]))
  })

  it('keeps lowest from 2d20kl1', () => {
    const parsed: ParsedDice = {
      groups: [{ count: 2, sides: 20, keep: 'lowest', keepCount: 1 }],
      modifier: 0,
    }
    const result = rollDice(parsed)
    expect(result.kept[0]).toBe(Math.min(...result.rolls[0]))
  })

  it('drops lowest from 4d6dl1', () => {
    const parsed: ParsedDice = {
      groups: [{ count: 4, sides: 6, drop: 'lowest', dropCount: 1 }],
      modifier: 0,
    }
    const result = rollDice(parsed)
    expect(result.rolls[0]).toHaveLength(4)
    expect(result.kept).toHaveLength(3)
    const sorted = [...result.rolls[0]].sort((a, b) => a - b)
    expect(result.kept.sort((a, b) => a - b)).toEqual(sorted.slice(1))
  })

  it('handles multiple dice groups: d8+d6+3', () => {
    const parsed: ParsedDice = {
      groups: [{ count: 1, sides: 8 }, { count: 1, sides: 6 }],
      modifier: 3,
    }
    const result = rollDice(parsed)
    expect(result.rolls).toHaveLength(2)
    expect(result.kept).toHaveLength(2)
    expect(result.total).toBe(result.kept[0] + result.kept[1] + 3)
  })
})
