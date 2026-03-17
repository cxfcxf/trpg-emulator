// src/rag/chunker.ts
import type { PageText } from './pdf-parser'
import type { Chunk } from '../types'

const CHUNK_SIZE = 2000
const OVERLAP = 200
const HEADING_RE = /^[A-Z][A-Z\s\d:—–-]{2,80}$/

function detectHeading(text: string): string | null {
  const lines = text.split('\n')
  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed && HEADING_RE.test(trimmed)) {
      return trimmed
    }
  }
  return null
}

export function chunkPages(pages: PageText[]): Chunk[] {
  // Concatenate all pages with page markers
  const segments: { text: string; pageNumber: number }[] = []
  for (const page of pages) {
    segments.push({ text: page.text, pageNumber: page.pageNumber })
  }

  // Join all text
  const fullText = segments.map((s) => s.text).join('\n')

  // Build page offset map
  const pageOffsets: { offset: number; pageNumber: number }[] = []
  let offset = 0
  for (const seg of segments) {
    pageOffsets.push({ offset, pageNumber: seg.pageNumber })
    offset += seg.text.length + 1 // +1 for \n
  }

  function pageAtOffset(off: number): number {
    let page = 1
    for (const po of pageOffsets) {
      if (off >= po.offset) page = po.pageNumber
    }
    return page
  }

  const chunks: Chunk[] = []
  let pos = 0
  let chunkIndex = 0

  while (pos < fullText.length) {
    let end = Math.min(pos + CHUNK_SIZE, fullText.length)

    // Try to break at sentence boundary
    if (end < fullText.length) {
      const searchStart = Math.max(end - 200, pos)
      const slice = fullText.slice(searchStart, end)
      const lastPeriod = slice.lastIndexOf('. ')
      if (lastPeriod !== -1) {
        end = searchStart + lastPeriod + 2
      }
    }

    const text = fullText.slice(pos, end)
    const heading = detectHeading(text)

    chunks.push({
      text,
      pageNumber: pageAtOffset(pos),
      chunkIndex,
      sectionHeading: heading,
    })

    // If we've reached the end, no more chunks needed
    if (end >= fullText.length) break

    chunkIndex++
    pos = end - OVERLAP
    // Prevent infinite loop if we haven't advanced
    if (pos <= 0 && chunkIndex > 0) break
  }

  return chunks
}
