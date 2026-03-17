// src/dice/parser.ts

export interface DiceGroup {
  count: number
  sides: number
  keep?: 'highest' | 'lowest'
  keepCount?: number
  drop?: 'lowest' | 'highest'
  dropCount?: number
}

export interface ParsedDice {
  groups: DiceGroup[]
  modifier: number
}

const DICE_GROUP_RE = /(\d*)d(\d+)(?:(kh|kl)(\d+))?(?:(dl|dh)(\d+))?/g
const MODIFIER_RE = /([+-]\d+)(?!.*d)/g

export function parseDiceExpression(input: string): ParsedDice {
  const expr = input.replace(/\s/g, '').toLowerCase()
  if (!expr) throw new Error('Empty dice expression')

  const groups: DiceGroup[] = []
  let match: RegExpExecArray | null

  const groupRe = new RegExp(DICE_GROUP_RE.source, 'g')
  while ((match = groupRe.exec(expr)) !== null) {
    const group: DiceGroup = {
      count: match[1] ? parseInt(match[1]) : 1,
      sides: parseInt(match[2]),
    }
    if (match[3] === 'kh') {
      group.keep = 'highest'
      group.keepCount = parseInt(match[4])
    } else if (match[3] === 'kl') {
      group.keep = 'lowest'
      group.keepCount = parseInt(match[4])
    }
    if (match[5] === 'dl') {
      group.drop = 'lowest'
      group.dropCount = parseInt(match[6])
    } else if (match[5] === 'dh') {
      group.drop = 'highest'
      group.dropCount = parseInt(match[6])
    }
    groups.push(group)
  }

  if (groups.length === 0) throw new Error(`Invalid dice expression: ${input}`)

  // Extract modifier: find numeric terms that aren't part of dice groups
  let modifier = 0
  const withoutDice = expr.replace(/(\d*)d(\d+)(?:(?:kh|kl)\d+)?(?:(?:dl|dh)\d+)?/g, '')
  const modMatch = withoutDice.match(/([+-]?\d+)/g)
  if (modMatch) {
    modifier = modMatch.reduce((sum, m) => sum + parseInt(m), 0)
  }

  return { groups, modifier }
}
