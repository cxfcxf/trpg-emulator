import type { GameState, ChatMessage } from '../types'
import type { LlmProvider } from '../llm/types'
import { callDmAgent } from '../agents/dm-agent'
import { callPlayerAgent } from '../agents/player-agent'
import { applyUpdates } from '../state/game-state'
import { roll } from '../dice'

interface TurnInput {
  provider: LlmProvider
  gameState: GameState
  system: string
  chatHistory: ChatMessage[]
  ragChunks: string[]
  language?: string
}

interface TurnResult {
  messages: ChatMessage[]
  newState: GameState
  waitingForHuman: boolean
}

export async function resolveTurn(input: TurnInput): Promise<TurnResult> {
  const { provider, system, chatHistory, ragChunks, language } = input
  let state = { ...input.gameState }
  const newMessages: ChatMessage[] = []

  // 1. DM narrates
  const dmResponse = await callDmAgent({
    provider,
    gameState: state,
    system,
    recentHistory: chatHistory,
    ragChunks,
    language,
  })

  newMessages.push({
    id: crypto.randomUUID(),
    role: 'dm',
    characterName: 'Dungeon Master',
    content: dmResponse.narration,
    timestamp: Date.now(),
  })

  // 2. Resolve any roll requests
  if (dmResponse.rollRequests) {
    for (const req of dmResponse.rollRequests) {
      const result = roll(req.expression)
      newMessages.push({
        id: crypto.randomUUID(),
        role: 'system',
        content: `${req.character} rolls ${req.check}: ${result.total} (${req.expression})`,
        rollResult: result,
        timestamp: Date.now(),
      })
    }
  }

  // 3. Apply state updates
  if (dmResponse.stateUpdates) {
    state = applyUpdates(state, dmResponse.stateUpdates)
  }

  // 4. AI players act (skip human)
  let waitingForHuman = false
  for (const character of state.party) {
    if (character.isHuman) {
      waitingForHuman = true
      continue
    }

    try {
      const playerResponse = await callPlayerAgent({
        provider,
        character,
        gameState: state,
        system,
        recentHistory: [...chatHistory, ...newMessages],
        language,
      })

      let content = playerResponse.action
      if (playerResponse.dialogue) {
        content += ` "${playerResponse.dialogue}"`
      }

      newMessages.push({
        id: crypto.randomUUID(),
        role: 'player',
        characterName: character.name,
        content,
        timestamp: Date.now(),
      })
    } catch (err) {
      // Graceful failure: skip turn
      newMessages.push({
        id: crypto.randomUUID(),
        role: 'player',
        characterName: character.name,
        content: `(${character.name} hesitates)`,
        timestamp: Date.now(),
      })
    }
  }

  state = { ...state, turn: state.turn + 1 }

  return { messages: newMessages, newState: state, waitingForHuman }
}
