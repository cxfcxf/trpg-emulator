// src/llm/gemini.ts
import type { LlmProvider, Message, ChatOptions } from './types'

export class GeminiProvider implements LlmProvider {
  name = 'gemini'
  supportsEmbedding = true
  private apiKey: string
  private chatModel: string
  private embeddingModel: string

  constructor(
    apiKey: string,
    chatModel: string = 'gemini-2.5-flash',
    embeddingModel: string = 'gemini-embedding-001',
  ) {
    this.apiKey = apiKey
    this.chatModel = chatModel
    this.embeddingModel = embeddingModel
  }

  async chat(messages: Message[], options?: ChatOptions): Promise<string> {
    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }))

    const systemInstruction = messages.find((m) => m.role === 'system')

    const body: Record<string, unknown> = { contents }
    if (systemInstruction) {
      body.systemInstruction = { parts: [{ text: systemInstruction.content }] }
    }
    if (options) {
      const config: Record<string, unknown> = {}
      if (options.temperature !== undefined) config.temperature = options.temperature
      if (options.maxTokens !== undefined) config.maxOutputTokens = options.maxTokens
      if (options.jsonMode) config.responseMimeType = 'application/json'
      body.generationConfig = config
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.chatModel}:generateContent?key=${this.apiKey}`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Gemini API error ${res.status}: ${text}`)
    }

    const data = await res.json()
    return data.candidates[0].content.parts[0].text
  }

  async embed(texts: string[]): Promise<Float32Array[]> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.embeddingModel}:batchEmbedContents?key=${this.apiKey}`

    const requests = texts.map((text) => ({
      model: `models/${this.embeddingModel}`,
      content: { parts: [{ text }] },
    }))

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests }),
    })

    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Gemini Embedding API error ${res.status}: ${text}`)
    }

    const data = await res.json()
    return data.embeddings.map(
      (e: { values: number[] }) => new Float32Array(e.values),
    )
  }
}
