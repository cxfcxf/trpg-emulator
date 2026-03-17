// src/agents/__tests__/dm-agent.test.ts
import { describe, it, expect, vi } from 'vitest'
import { callDmAgent } from '../dm-agent'
import type { GameState, ChatMessage } from '../../types'
import type { LlmProvider } from '../../llm/types'

const mockState: GameState = {
  sessionId: 's1',
  moduleId: 'm1',
  currentLocation: 'Tavern',
  turn: 1,
  phase: 'exploration',
  party: [],
  npcsEncountered: [],
  plotFlags: {},
  historySummaries: [],
}

describe('callDmAgent', () => {
  it('parses valid DM JSON response', async () => {
    const mockProvider: LlmProvider = {
      name: 'mock',
      supportsEmbedding: false,
      chat: vi.fn().mockResolvedValue(JSON.stringify({
        narration: 'You see a dark corridor.',
        rollRequests: [{ character: 'Thorin', check: 'Perception', expression: 'd20+3' }],
        stateUpdates: [{ type: 'setLocation', location: 'Dark Corridor' }],
      })),
    }

    const result = await callDmAgent({
      provider: mockProvider,
      gameState: mockState,
      system: 'D&D 5e',
      recentHistory: [],
      ragChunks: ['The corridor is dark and damp.'],
    })

    expect(result.narration).toBe('You see a dark corridor.')
    expect(result.rollRequests).toHaveLength(1)
    expect(result.stateUpdates).toHaveLength(1)
  })

  it('handles response with narration only', async () => {
    const mockProvider: LlmProvider = {
      name: 'mock',
      supportsEmbedding: false,
      chat: vi.fn().mockResolvedValue(JSON.stringify({
        narration: 'The room is quiet.',
      })),
    }

    const result = await callDmAgent({
      provider: mockProvider,
      gameState: mockState,
      system: 'D&D 5e',
      recentHistory: [],
      ragChunks: [],
    })

    expect(result.narration).toBe('The room is quiet.')
    expect(result.rollRequests).toBeUndefined()
  })
})
