// src/state/__tests__/persistence.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { SaveManager } from '../persistence'
import type { SaveSlot, GameState } from '../../types'

const mockGameState: GameState = {
  sessionId: 's1',
  moduleId: 'm1',
  currentLocation: 'Tavern',
  turn: 5,
  phase: 'exploration',
  party: [],
  npcsEncountered: [],
  plotFlags: {},
  historySummaries: [],
}

describe('SaveManager', () => {
  let manager: SaveManager

  beforeEach(async () => {
    // fresh DB per test
    indexedDB = new IDBFactory()
    manager = new SaveManager()
  })

  it('creates and retrieves a save', async () => {
    const id = await manager.save({
      name: 'Test Save',
      moduleId: 'm1',
      gameState: mockGameState,
      chatHistory: [],
      characters: [],
    })
    const slot = await manager.load(id)
    expect(slot).toBeDefined()
    expect(slot!.name).toBe('Test Save')
    expect(slot!.gameState.turn).toBe(5)
  })

  it('lists all saves', async () => {
    await manager.save({ name: 'Save 1', moduleId: 'm1', gameState: mockGameState, chatHistory: [], characters: [] })
    await manager.save({ name: 'Save 2', moduleId: 'm2', gameState: mockGameState, chatHistory: [], characters: [] })
    const list = await manager.list()
    expect(list).toHaveLength(2)
  })

  it('updates an existing save', async () => {
    const id = await manager.save({ name: 'Save', moduleId: 'm1', gameState: mockGameState, chatHistory: [], characters: [] })
    const updated = { ...mockGameState, turn: 10 }
    await manager.update(id, { gameState: updated })
    const slot = await manager.load(id)
    expect(slot!.gameState.turn).toBe(10)
  })

  it('deletes a save', async () => {
    const id = await manager.save({ name: 'Save', moduleId: 'm1', gameState: mockGameState, chatHistory: [], characters: [] })
    await manager.delete(id)
    const slot = await manager.load(id)
    expect(slot).toBeUndefined()
  })
})
