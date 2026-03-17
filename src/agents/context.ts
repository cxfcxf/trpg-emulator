// src/agents/context.ts
import type { ChatMessage } from '../types'
import type { LlmProvider, Message } from '../llm/types'

const DEFAULT_WINDOW = 20

export function buildSlidingWindow(
  history: ChatMessage[],
  windowSize: number = DEFAULT_WINDOW,
): ChatMessage[] {
  if (history.length <= windowSize) return history
  return history.slice(history.length - windowSize)
}

export function shouldCompress(
  historyLength: number,
  windowSize: number = DEFAULT_WINDOW,
): boolean {
  return historyLength > windowSize
}

export async function compressHistory(
  messages: ChatMessage[],
  provider: LlmProvider,
): Promise<string> {
  const text = messages
    .map((m) => `${m.characterName || m.role}: ${m.content}`)
    .join('\n')

  const prompt = `Summarize this TTRPG session history in 2-3 sentences, focusing on key events, decisions, and discoveries:\n\n${text}`

  return provider.chat(
    [{ role: 'user', content: prompt }],
    { temperature: 0.3, maxTokens: 200 },
  )
}

export function chatMessagesToLlmMessages(
  systemPrompt: string,
  historySummaries: string[],
  recentHistory: ChatMessage[],
): Message[] {
  const messages: Message[] = [{ role: 'system', content: systemPrompt }]

  if (historySummaries.length > 0) {
    messages.push({
      role: 'user',
      content: `Previous session summary:\n${historySummaries.join('\n')}`,
    })
  }

  for (const msg of recentHistory) {
    messages.push({
      role: msg.role === 'dm' ? 'assistant' : 'user',
      content: msg.characterName
        ? `[${msg.characterName}]: ${msg.content}`
        : msg.content,
    })
  }

  // Gemini requires at least one user message
  if (!messages.some((m) => m.role === 'user')) {
    messages.push({ role: 'user', content: '开始冒险吧。描述场景，介绍设定。Begin the adventure. Set the scene and introduce the setting.' })
  }

  return messages
}
