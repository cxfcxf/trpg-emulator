// src/llm/__tests__/gemini.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { GeminiProvider } from '../gemini'

const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

describe('GeminiProvider', () => {
  let provider: GeminiProvider

  beforeEach(() => {
    provider = new GeminiProvider('test-api-key', 'gemini-2.5-flash', 'text-embedding-004')
    mockFetch.mockReset()
  })

  it('sends chat request and returns text', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Hello world' }] } }],
      }),
    })

    const result = await provider.chat([{ role: 'user', content: 'Hi' }])
    expect(result).toBe('Hello world')
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  it('sends batch embed request and returns vectors', async () => {
    const fakeVector = new Array(768).fill(0.1)
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        embeddings: [{ values: fakeVector }],
      }),
    })

    const result = await provider.embed!(['test text'])
    expect(result).toHaveLength(1)
    expect(result[0]).toBeInstanceOf(Float32Array)
    expect(result[0].length).toBe(768)
  })

  it('throws on API error', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 429,
      statusText: 'Too Many Requests',
      text: async () => 'rate limited',
    })

    await expect(provider.chat([{ role: 'user', content: 'Hi' }])).rejects.toThrow()
  })
})
