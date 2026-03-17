// src/llm/types.ts

export interface Message {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface ChatOptions {
  temperature?: number
  maxTokens?: number
  jsonMode?: boolean
}

export interface LlmProvider {
  name: string
  chat(messages: Message[], options?: ChatOptions): Promise<string>
  supportsEmbedding: boolean
  embed?(texts: string[]): Promise<Float32Array[]>
}

export interface ProviderConfig {
  provider: string
  apiKey: string
  chatModel?: string
  embeddingModel?: string
}
