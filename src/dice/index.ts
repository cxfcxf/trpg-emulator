// src/dice/index.ts
import { parseDiceExpression } from './parser'
import { rollDice } from './roller'
import type { RollResult } from '../types'

export { parseDiceExpression } from './parser'
export { rollDice } from './roller'
export type { ParsedDice, DiceGroup } from './parser'

export function roll(expression: string): RollResult {
  const parsed = parseDiceExpression(expression)
  const result = rollDice(parsed)
  return { ...result, expression }
}
