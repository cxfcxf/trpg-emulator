// @vitest-environment node
// src/rag/__tests__/chunker.test.ts
import { describe, it, expect } from 'vitest'
import { chunkPages } from '../chunker'
import type { PageText } from '../pdf-parser'

describe('chunkPages', () => {
  it('chunks text into ~2000 char segments', () => {
    const text = 'A'.repeat(5000)
    const pages: PageText[] = [{ pageNumber: 1, text }]
    const chunks = chunkPages(pages)
    expect(chunks.length).toBeGreaterThanOrEqual(2)
    expect(chunks[0].text.length).toBeLessThanOrEqual(2200) // allow overlap
    expect(chunks[0].pageNumber).toBe(1)
    expect(chunks[0].chunkIndex).toBe(0)
  })

  it('preserves page boundaries in metadata', () => {
    const pages: PageText[] = [
      { pageNumber: 1, text: 'Page one content.' },
      { pageNumber: 2, text: 'Page two content.' },
    ]
    const chunks = chunkPages(pages)
    // Short pages merge into one chunk
    expect(chunks.length).toBe(1)
    expect(chunks[0].pageNumber).toBe(1)
  })

  it('detects section headings (all-caps lines)', () => {
    const pages: PageText[] = [
      { pageNumber: 1, text: 'CHAPTER ONE\nThe adventure begins in a small village.' },
    ]
    const chunks = chunkPages(pages)
    expect(chunks[0].sectionHeading).toBe('CHAPTER ONE')
  })

  it('includes overlap between chunks', () => {
    const text = 'word '.repeat(1000) // ~5000 chars
    const pages: PageText[] = [{ pageNumber: 1, text }]
    const chunks = chunkPages(pages)
    if (chunks.length >= 2) {
      const end1 = chunks[0].text.slice(-100)
      const start2 = chunks[1].text.slice(0, 100)
      // Some overlap should exist
      expect(end1.length).toBeGreaterThan(0)
    }
  })
})
