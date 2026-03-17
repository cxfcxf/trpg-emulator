// src/dice/roller.ts
import type { ParsedDice, DiceGroup } from './parser'
import type { RollResult } from '../types'

function randomInt(min: number, max: number): number {
  const range = max - min + 1
  const array = new Uint32Array(1)
  crypto.getRandomValues(array)
  return min + (array[0] % range)
}

function rollGroup(group: DiceGroup): { rolls: number[]; kept: number[] } {
  const rolls: number[] = []
  for (let i = 0; i < group.count; i++) {
    rolls.push(randomInt(1, group.sides))
  }

  let kept = [...rolls]

  if (group.keep === 'highest' && group.keepCount !== undefined) {
    kept = [...rolls].sort((a, b) => b - a).slice(0, group.keepCount)
  } else if (group.keep === 'lowest' && group.keepCount !== undefined) {
    kept = [...rolls].sort((a, b) => a - b).slice(0, group.keepCount)
  }

  if (group.drop === 'lowest' && group.dropCount !== undefined) {
    const sorted = [...rolls].sort((a, b) => a - b)
    kept = sorted.slice(group.dropCount)
  } else if (group.drop === 'highest' && group.dropCount !== undefined) {
    const sorted = [...rolls].sort((a, b) => b - a)
    kept = sorted.slice(group.dropCount)
  }

  return { rolls, kept }
}

export function rollDice(parsed: ParsedDice): RollResult {
  const allRolls: number[][] = []
  const allKept: number[] = []

  for (const group of parsed.groups) {
    const { rolls, kept } = rollGroup(group)
    allRolls.push(rolls)
    allKept.push(...kept)
  }

  const sum = allKept.reduce((a, b) => a + b, 0)

  return {
    expression: '',
    rolls: allRolls,
    kept: allKept,
    modifier: parsed.modifier,
    total: sum + parsed.modifier,
  }
}
