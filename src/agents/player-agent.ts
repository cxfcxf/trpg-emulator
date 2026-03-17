// src/agents/player-agent.ts
import type { GameState, ChatMessage, CharacterState, PlayerResponse } from '../types'
import type { LlmProvider } from '../llm/types'
import { buildPlayerSystemPrompt } from './prompts'
import { buildSlidingWindow, chatMessagesToLlmMessages } from './context'

interface PlayerAgentInput {
  provider: LlmProvider
  character: CharacterState
  gameState: GameState
  system: string
  recentHistory: ChatMessage[]
  language?: string
}

export async function callPlayerAgent(input: PlayerAgentInput): Promise<PlayerResponse> {
  const { provider, character, gameState, system, recentHistory, language } = input

  const systemPrompt = buildPlayerSystemPrompt(character, system, language)

  const messages = chatMessagesToLlmMessages(
    systemPrompt,
    gameState.historySummaries,
    buildSlidingWindow(recentHistory),
  )

  const response = await provider.chat(messages, {
    temperature: 0.8,
    jsonMode: true,
  })

  const parsed: PlayerResponse = JSON.parse(response)

  if (!parsed.action || typeof parsed.action !== 'string') {
    throw new Error(`Player ${character.name} response missing action field`)
  }

  return parsed
}
