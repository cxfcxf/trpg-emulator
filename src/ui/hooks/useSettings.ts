import { useState, useCallback } from 'react'
import type { ProviderConfig } from '../../llm/types'

interface Settings {
  chatProvider: ProviderConfig
  embeddingProvider: ProviderConfig
  autoSaveInterval: number
}

const DEFAULT_SETTINGS: Settings = {
  chatProvider: { provider: 'gemini', apiKey: '', chatModel: 'gemini-2.5-flash' },
  embeddingProvider: { provider: 'gemini', apiKey: '', embeddingModel: 'text-embedding-004' },
  autoSaveInterval: 1,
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
