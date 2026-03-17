// src/agents/dm-agent.ts
import type { GameState, ChatMessage, DmResponse } from '../types'
import type { LlmProvider } from '../llm/types'
import { buildDmSystemPrompt } from './prompts'
import { buildSlidingWindow, chatMessagesToLlmMessages } from './context'

interface DmAgentInput {
  provider: LlmProvider
  gameState: GameState
  system: string
  recentHistory: ChatMessage[]
  ragChunks: string[]
  language?: string
}

export async function callDmAgent(input: DmAgentInput): Promise<DmResponse> {
  const { provider, gameState, system, recentHistory, ragChunks, language } = input

  const systemPrompt = buildDmSystemPrompt(system, gameState, language)

  const contextAddition = ragChunks.length > 0
    ? `\n\nRELEVANT MODULE CONTENT:\n${ragChunks.join('\n---\n')}`
    : ''

  const messages = chatMessagesToLlmMessages(
    systemPrompt + contextAddition,
    gameState.historySummaries,
    buildSlidingWindow(recentHistory),
  )

  const response = await provider.chat(messages, {
    temperature: 0.7,
    jsonMode: true,
  })

  const parsed: DmResponse = JSON.parse(response)

  if (!parsed.narration || typeof parsed.narration !== 'string') {
    throw new Error('DM response missing narration field')
  }

  return parsed
}
