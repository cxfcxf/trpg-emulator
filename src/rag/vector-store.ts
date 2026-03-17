// src/rag/vector-store.ts

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  let dot = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    normA += a[i] * a[i]
    normB += b[i] * b[i]
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB)
  if (denom === 0) return 0
  return dot / denom
}

export interface SearchResult {
  index: number
  score: number
}

export function findTopK(
  query: Float32Array,
  vectors: Float32Array[],
  k: number,
): SearchResult[] {
  const scored = vectors.map((v, index) => ({
    index,
    score: cosineSimilarity(query, v),
  }))
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, k)
}
