import { useState, useCallback } from 'react'
import type { ProviderConfig } from '../../llm/types'

export interface ImageProviderConfig {
  apiKey: string
  model: string
  enabled: boolean
}

export interface Settings {
  chatProvider: ProviderConfig
  embeddingProvider: ProviderConfig
  imageProvider: ImageProviderConfig
  autoSaveInterval: number
  embeddingBatchSize: number
  language: string
  chatFontSize?: number
}

const DEFAULT_SETTINGS: Settings = {
  chatProvider: { provider: 'gemini', apiKey: '', chatModel: 'gemini-2.5-flash' },
  embeddingProvider: { provider: 'gemini', apiKey: '', embeddingModel: 'gemini-embedding-001' },
  imageProvider: { apiKey: '', model: 'gemini-3.1-flash-image-preview', enabled: false },
  autoSaveInterval: 1,
  embeddingBatchSize: 50,
  language: '中文',
}

export function useSettings() {
  const [settings, setSettingsState] = useState<Settings>(() => {
    const stored = localStorage.getItem('trpg-settings')
    return stored ? { ...DEFAULT_SETTINGS, ...JSON.parse(stored) } : DEFAULT_SETTINGS
  })

  const setSettings = useCallback((next: Partial<Settings>) => {
    setSettingsState((prev) => {
      const updated = { ...prev, ...next }
      localStorage.setItem('trpg-settings', JSON.stringify(updated))
      return updated
    })
  }, [])

  return { settings, setSettings }
}
