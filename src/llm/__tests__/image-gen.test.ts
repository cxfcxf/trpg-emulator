import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { generateSceneImage } from '../image-gen'

describe('generateSceneImage', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    globalThis.fetch = vi.fn()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('returns data URL on success', async () => {
    const mockFetch = globalThis.fetch as ReturnType<typeof vi.fn>
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        candidates: [{
          content: {
            parts: [{
              inlineData: {
                mimeType: 'image/png',
                data: 'iVBORw0KGgo=',
              },
            }],
          },
        }],
      }),
    })

    const result = await generateSceneImage('test-key', 'A dark tavern')
    expect(result).toBe('data:image/png;base64,iVBORw0KGgo=')
    expect(mockFetch).toHaveBeenCalledOnce()
    const [url, opts] = mockFetch.mock.calls[0]
    expect(url).toContain('gemini-3.1-flash-image-preview')
    expect(url).toContain('test-key')
    expect(JSON.parse(opts.body).contents[0].parts[0].text).toContain('A dark tavern')
  })

  it('returns undefined on API error', async () => {
    const mockFetch = globalThis.fetch as ReturnType<typeof vi.fn>
    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
      text: () => Promise.resolve('server error'),
    })

    const result = await generateSceneImage('test-key', 'A dark tavern')
    expect(result).toBeUndefined()
  })

  it('returns undefined on network error', async () => {
    const mockFetch = globalThis.fetch as ReturnType<typeof vi.fn>
    mockFetch.mockRejectedValue(new Error('network failure'))

    const result = await generateSceneImage('test-key', 'A dark tavern')
    expect(result).toBeUndefined()
  })

  it('returns undefined when response has no image parts', async () => {
    const mockFetch = globalThis.fetch as ReturnType<typeof vi.fn>
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        candidates: [{
          content: {
            parts: [{ text: 'Sorry, I cannot generate that image.' }],
          },
        }],
      }),
    })

    const result = await generateSceneImage('test-key', 'A dark tavern')
    expect(result).toBeUndefined()
  })
})
