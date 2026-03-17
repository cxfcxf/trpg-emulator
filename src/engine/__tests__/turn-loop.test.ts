import { describe, it, expect, vi } from 'vitest'
import { resolveTurn } from '../turn-loop'
import type { GameState } from '../../types'
import type { LlmProvider } from '../../llm/types'

const mockState: GameState = {
  sessionId: 's1',
  moduleId: 'm1',
  currentLocation: 'Tavern',
  turn: 0,
  phase: 'exploration',
  party: [
    {
      id: 'p1', name: 'Thorin', role: 'Fighter', stats: {}, backstory: '',
      hp: 45, maxHp: 45, ac: 18, conditions: [], inventory: [], isHuman: false,
      personality: 'brave',
    },
    {
      id: 'p2', name: 'You', role: 'Cleric', stats: {}, backstory: '',
      hp: 38, maxHp: 38, ac: 16, conditions: [], inventory: [], isHuman: true,
    },
  ],
  npcsEncountered: [],
  plotFlags: {},
  historySummaries: [],
}

describe('resolveTurn', () => {
  it('calls DM agent and AI players, skips human', async () => {
    const mockProvider: LlmProvider = {
      name: 'mock',
      supportsEmbedding: false,
      chat: vi.fn()
        .mockResolvedValueOnce(JSON.stringify({ narration: 'The tavern is warm.' }))
        .mockResolvedValueOnce(JSON.stringify({ action: 'I drink ale.', dialogue: 'Cheers!' })),
    }

    const result = await resolveTurn({
      provider: mockProvider,
      gameState: mockState,
      system: 'D&D 5e',
      chatHistory: [],
      ragChunks: [],
    })

    expect(result.messages.length).toBeGreaterThanOrEqual(2) // DM + Thorin
    expect(result.newState.turn).toBe(1)
    expect(result.waitingForHuman).toBe(true)
  })
})
