// src/rag/__tests__/pdf-parser.test.ts
import { describe, it, expect, vi } from 'vitest'
import { extractTextFromPdf } from '../pdf-parser'

// Mock pdfjs-dist since we can't load real PDFs in unit tests
vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: { workerSrc: '' },
  getDocument: vi.fn().mockReturnValue({
    promise: Promise.resolve({
      numPages: 2,
      getPage: vi.fn().mockImplementation((pageNum: number) =>
        Promise.resolve({
          getTextContent: () =>
            Promise.resolve({
              items: [
                { str: `Page ${pageNum} line 1. `, transform: [0, 0, 0, 12, 0, 0] },
                { str: `Page ${pageNum} line 2.`, transform: [0, 0, 0, 12, 0, 0] },
              ],
            }),
        }),
      ),
    }),
  }),
}))

describe('extractTextFromPdf', () => {
  it('extracts text from all pages', async () => {
    const pages = await extractTextFromPdf(new ArrayBuffer(0))
    expect(pages).toHaveLength(2)
    expect(pages[0].pageNumber).toBe(1)
    expect(pages[0].text).toContain('Page 1 line 1')
    expect(pages[1].pageNumber).toBe(2)
  })
})
