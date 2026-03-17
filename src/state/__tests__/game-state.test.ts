// src/state/__tests__/game-state.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import { createInitialGameState, applyUpdates } from '../game-state'
import type { CharacterState, GameState, GameStateUpdate } from '../../types'

const mockCharacter: CharacterState = {
  id: 'char-1',
  name: 'Thorin',
  role: 'Fighter',
  stats: { str: 16 },
  backstory: 'A dwarf.',
  hp: 45,
  maxHp: 45,
  ac: 18,
  conditions: [],
  inventory: ['axe'],
  isHuman: false,
}

describe('createInitialGameState', () => {
  it('creates state with party and defaults', () => {
    const state = createInitialGameState('mod-1', [mockCharacter])
    expect(state.moduleId).toBe('mod-1')
    expect(state.party).toHaveLength(1)
    expect(state.turn).toBe(0)
    expect(state.phase).toBe('exploration')
    expect(state.historySummaries).toEqual([])
  })
})

describe('applyUpdates', () => {
  let state: GameState

  beforeEach(() => {
    state = createInitialGameState('mod-1', [mockCharacter])
  })

  it('applies setLocation', () => {
    const updated = applyUpdates(state, [{ type: 'setLocation', location: 'Room 5' }])
    expect(updated.currentLocation).toBe('Room 5')
  })

  it('applies setPhase', () => {
    const updated = applyUpdates(state, [{ type: 'setPhase', phase: 'combat' }])
    expect(updated.phase).toBe('combat')
  })

  it('applies updateCharacter', () => {
    const updated = applyUpdates(state, [
      { type: 'updateCharacter', characterId: 'char-1', changes: { hp: 30 } },
    ])
    expect(updated.party[0].hp).toBe(30)
    expect(updated.party[0].name).toBe('Thorin') // unchanged fields preserved
  })

  it('skips updateCharacter with unknown id', () => {
    const updated = applyUpdates(state, [
      { type: 'updateCharacter', characterId: 'unknown', changes: { hp: 0 } },
    ])
    expect(updated.party[0].hp).toBe(45) // unchanged
  })

  it('applies addNpc', () => {
    const updated = applyUpdates(state, [
      { type: 'addNpc', npc: { name: 'Bob', disposition: 'friendly', lastInteractionSummary: 'Met at tavern' } },
    ])
    expect(updated.npcsEncountered).toHaveLength(1)
    expect(updated.npcsEncountered[0].name).toBe('Bob')
  })

  it('applies setPlotFlag', () => {
    const updated = applyUpdates(state, [
      { type: 'setPlotFlag', flag: 'found_key', value: true },
    ])
    expect(updated.plotFlags.found_key).toBe(true)
  })

  it('applies setCombatState and clearCombatState', () => {
    let updated = applyUpdates(state, [
      { type: 'setCombatState', combatState: { initiativeOrder: ['char-1'], currentTurn: 0, round: 1 } },
    ])
    expect(updated.combatState).toBeDefined()

    updated = applyUpdates(updated, [{ type: 'clearCombatState' }])
    expect(updated.combatState).toBeUndefined()
  })

  it('applies multiple updates sequentially', () => {
    const updated = applyUpdates(state, [
      { type: 'setLocation', location: 'Dungeon' },
      { type: 'setPhase', phase: 'combat' },
      { type: 'setPlotFlag', flag: 'entered_dungeon', value: true },
    ])
    expect(updated.currentLocation).toBe('Dungeon')
    expect(updated.phase).toBe('combat')
    expect(updated.plotFlags.entered_dungeon).toBe(true)
  })
})
