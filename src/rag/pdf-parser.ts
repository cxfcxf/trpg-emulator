// src/rag/pdf-parser.ts
import * as pdfjsLib from 'pdfjs-dist'
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker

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
      .map((item) => ('str' in item ? item.str : ''))
      .join('')
    pages.push({ pageNumber: i, text })
  }

  return pages
}
