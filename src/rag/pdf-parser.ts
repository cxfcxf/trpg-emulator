// src/rag/pdf-parser.ts
import * as pdfjsLib from 'pdfjs-dist'

export interface PageText {
  pageNumber: number
  text: string
}

export async function extractTextFromPdf(buffer: ArrayBuffer): Promise<PageText[]> {
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise
  const pages: PageText[] = []

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    const text = content.items
      .map((item: { str: string }) => item.str)
      .join('')
    pages.push({ pageNumber: i, text })
  }

  return pages
}
