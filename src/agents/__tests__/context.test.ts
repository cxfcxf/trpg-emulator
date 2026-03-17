// src/agents/__tests__/context.test.ts
import { describe, it, expect } from 'vitest'
import { buildSlidingWindow, shouldCompress } from '../context'
import type { ChatMessage } from '../../types'

function makeMessages(count: number): ChatMessage[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `msg-${i}`,
    role: 'dm' as const,
    content: `Message ${i}`,
    timestamp: Date.now() + i,
  }))
}

describe('buildSlidingWindow', () => {
  it('returns all messages if under limit', () => {
    const msgs = makeMessages(10)
    const window = buildSlidingWindow(msgs, 20)
    expect(window).toHaveLength(10)
  })

  it('returns only last N messages if over limit', () => {
    const msgs = makeMessages(30)
    const window = buildSlidingWindow(msgs, 20)
    expect(window).toHaveLength(20)
    expect(window[0].id).toBe('msg-10')
  })
})

describe('shouldCompress', () => {
  it('returns true when history exceeds window size', () => {
    expect(shouldCompress(25, 20)).toBe(true)
  })

  it('returns false when history is within window', () => {
    expect(shouldCompress(15, 20)).toBe(false)
  })
})
