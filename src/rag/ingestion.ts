import { extractTextFromPdf } from './pdf-parser'
import { chunkPages } from './chunker'
import type { LlmProvider } from '../llm/types'
import type { ModuleData, Character } from '../types'

export interface IngestionProgress {
  stage: 'parsing' | 'chunking' | 'embedding' | 'extracting' | 'done'
  progress: number // 0-1
}

interface IngestionOptions {
  embeddingBatchSize?: number
}

export async function ingestModule(
  pdfBuffer: ArrayBuffer,
  provider: LlmProvider,
  onProgress?: (p: IngestionProgress) => void,
  options?: IngestionOptions,
): Promise<ModuleData> {
  // Stage 1: Parse PDF
  onProgress?.({ stage: 'parsing', progress: 0 })
  const pages = await extractTextFromPdf(pdfBuffer)
  onProgress?.({ stage: 'parsing', progress: 1 })

  // Stage 2: Chunk
  onProgress?.({ stage: 'chunking', progress: 0 })
  const chunks = chunkPages(pages)
  onProgress?.({ stage: 'chunking', progress: 1 })

  // Stage 3: Embed (batch with concurrency of 5)
  onProgress?.({ stage: 'embedding', progress: 0 })
  if (!provider.embed) {
    throw new Error(`Provider ${provider.name} does not support embeddings`)
  }

  const batchSize = options?.embeddingBatchSize ?? 50
  const vectors: Float32Array[] = []
  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize)
    const batchVectors = await provider.embed(batch.map((c) => c.text))
    vectors.push(...batchVectors)
    onProgress?.({ stage: 'embedding', progress: (i + batch.length) / chunks.length })
  }

  // Stage 4: Detect system + extract characters
  onProgress?.({ stage: 'extracting', progress: 0 })
  const firstChunks = chunks.slice(0, 20).map((c) => c.text).join('\n\n')

  const systemDetectPrompt = `Analyze this TTRPG adventure module text and respond with JSON:
{"system": "the TTRPG system (e.g. D&D 5e, Call of Cthulhu 7e, Pathfinder 2e)", "name": "the adventure module name"}

Text:
${firstChunks.slice(0, 4000)}`

  let systemInfo = { system: 'Unknown System', name: 'Unknown Module' }
  try {
    const raw = await provider.chat(
      [{ role: 'user', content: systemDetectPrompt }],
      { jsonMode: true, temperature: 0.1 },
    )
    systemInfo = JSON.parse(raw)
  } catch {
    console.warn('Failed to detect system, using defaults')
  }

  // Extract characters from first ~100 chunks only (characters are near the front of modules)
  const characters: Character[] = []
  const chunkBatchSize = 20 // ~10 pages worth
  const maxCharSearchChunks = Math.min(chunks.length, 100)
  for (let i = 0; i < maxCharSearchChunks; i += chunkBatchSize) {
    const batch = chunks.slice(i, i + chunkBatchSize)
    const batchText = batch.map((c) => c.text).join('\n\n').slice(0, 6000)

    const extractPrompt = `Extract any pre-generated player characters from this TTRPG module text.
Return JSON: {"characters": [{"name": "...", "role": "...", "stats": {...}, "backstory": "...", "personality": "..."}]}
Return {"characters": []} if none found.

Text:
${batchText}`

    try {
      const result = JSON.parse(
        await provider.chat(
          [{ role: 'user', content: extractPrompt }],
          { jsonMode: true, temperature: 0.1 },
        ),
      )
      if (result.characters?.length) {
        characters.push(
          ...result.characters.map((c: Character) => ({ ...c, rawText: batchText.slice(0, 500) })),
        )
      }
    } catch {
      console.warn(`Failed to extract characters from batch at chunk ${i}, skipping`)
    }
    onProgress?.({ stage: 'extracting', progress: (i + batch.length) / maxCharSearchChunks })
  }
  onProgress?.({ stage: 'extracting', progress: 1 })

  onProgress?.({ stage: 'done', progress: 1 })

  return {
    id: crypto.randomUUID(),
    name: systemInfo.name || 'Unknown Module',
    system: systemInfo.system || 'Unknown System',
    totalPages: pages.length,
    chunks,
    vectors,
    characters,
    createdAt: Date.now(),
  }
}
