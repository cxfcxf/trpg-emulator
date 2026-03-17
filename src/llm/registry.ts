// src/llm/registry.ts
import type { LlmProvider, ProviderConfig } from './types'
import { GeminiProvider } from './gemini'

export function createProvider(config: ProviderConfig): LlmProvider {
  switch (config.provider) {
    case 'gemini':
      return new GeminiProvider(config.apiKey, config.chatModel, config.embeddingModel)
    default:
      throw new Error(`Unknown provider: ${config.provider}`)
  }
}
