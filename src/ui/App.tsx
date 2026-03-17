import { useState, useMemo } from 'react'
import type { ModuleData, Character, SaveSlot } from '../types'
import { createProvider } from '../llm/registry'
import { createInitialGameState } from '../state/game-state'
import { characterToState } from '../engine/character-setup'
import { SaveManager } from '../state/persistence'
import { useSettings } from './hooks/useSettings'
import { HomePage } from './pages/HomePage'
import { UploadPage } from './pages/UploadPage'
import { GamePage } from './pages/GamePage'
import { SettingsPage } from './pages/SettingsPage'
import './styles/global.css'
import './styles/game.css'

type Page = 'home' | 'upload' | 'game' | 'settings'

interface GameSession {
  module: ModuleData
  saveId: string
  initialState: import('../types').GameState
  chatHistory: import('../types').ChatMessage[]
}

export default function App() {
  const [page, setPage] = useState<Page>('home')
  const [session, setSession] = useState<GameSession | null>(null)
  const { settings } = useSettings()

  const provider = useMemo(
    () => createProvider(settings.chatProvider),
    [settings.chatProvider],
  )

  const handleNewAdventure = () => setPage('upload')

  const handleLoadSave = async (save: SaveSlot) => {
    const saveManager = new SaveManager()
    const module = await saveManager.loadModule(save.moduleId)
    if (!module) {
      alert('Module data not found. The module may need to be re-imported.')
      return
    }
    setSession({
      module,
      saveId: save.id,
      initialState: save.gameState,
      chatHistory: save.chatHistory ?? [],
    })
    setPage('game')
  }

  const handleStart = async (
    module: ModuleData,
    humanIndex: number,
    characters: Character[],
    saveName: string,
  ) => {
    const party = characters.map((c, i) => characterToState(c, i === humanIndex))
    const gameState = createInitialGameState(module.id, party, module.name)
    const saveManager = new SaveManager()
    await saveManager.saveModule(module)
    const saveId = await saveManager.save({
      name: saveName,
      moduleId: module.id,
      gameState,
      chatHistory: [],
      characters,
    })
    setSession({ module, saveId, initialState: gameState, chatHistory: [] })
    setPage('game')
  }

  return (
    <div className="app">
      {page === 'home' && (
        <HomePage
          onNewAdventure={handleNewAdventure}
          onLoadSave={handleLoadSave}
          onSettings={() => setPage('settings')}
        />
      )}
      {page === 'upload' && (
        <UploadPage
          provider={provider}
          embeddingBatchSize={settings.embeddingBatchSize}
          imageConfig={{
            apiKey: settings.imageProvider.apiKey || settings.chatProvider.apiKey,
            model: settings.imageProvider.model,
            enabled: settings.imageProvider.enabled,
          }}
          onStart={handleStart}
          onBack={() => setPage('home')}
        />
      )}
      {page === 'game' && session && (
        <GamePage
          provider={provider}
          module={session.module}
          initialState={session.initialState}
          initialChatHistory={session.chatHistory}
          saveId={session.saveId}
          language={settings.language}
          imageConfig={{
            apiKey: settings.imageProvider.apiKey || settings.chatProvider.apiKey,
            model: settings.imageProvider.model,
            enabled: settings.imageProvider.enabled,
          }}
          onExit={() => setPage('home')}
        />
      )}
      {page === 'settings' && (
        <SettingsPage onBack={() => setPage('home')} />
      )}
    </div>
  )
}
