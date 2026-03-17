// src/rag/__tests__/vector-store.test.ts
import { describe, it, expect } from 'vitest'
import { cosineSimilarity, findTopK } from '../vector-store'

describe('cosineSimilarity', () => {
  it('returns 1 for identical vectors', () => {
    const a = new Float32Array([1, 2, 3])
    const b = new Float32Array([1, 2, 3])
    expect(cosineSimilarity(a, b)).toBeCloseTo(1.0)
  })

  it('returns 0 for orthogonal vectors', () => {
    const a = new Float32Array([1, 0])
    const b = new Float32Array([0, 1])
    expect(cosineSimilarity(a, b)).toBeCloseTo(0.0)
  })

  it('returns -1 for opposite vectors', () => {
    const a = new Float32Array([1, 0])
    const b = new Float32Array([-1, 0])
    expect(cosineSimilarity(a, b)).toBeCloseTo(-1.0)
  })
})

describe('findTopK', () => {
  it('returns top-k most similar vectors', () => {
    const query = new Float32Array([1, 0, 0])
    const vectors = [
      new Float32Array([1, 0, 0]),    // exact match
      new Float32Array([0, 1, 0]),    // orthogonal
      new Float32Array([0.9, 0.1, 0]), // close
    ]
    const results = findTopK(query, vectors, 2)
    expect(results).toHaveLength(2)
    expect(results[0].index).toBe(0) // exact match first
    expect(results[1].index).toBe(2) // close second
  })

  it('returns fewer results if k > vectors.length', () => {
    const query = new Float32Array([1, 0])
    const vectors = [new Float32Array([1, 0])]
    const results = findTopK(query, vectors, 5)
    expect(results).toHaveLength(1)
  })
})
