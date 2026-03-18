import { useEffect, useCallback, useMemo, useState, useRef } from 'react'
import type { GameState, ModuleData, RollResult, ChatMessage } from '../../types'
import type { LlmProvider } from '../../llm/types'
import { useGameEngine } from '../hooks/useGameEngine'
import { useSettings } from '../hooks/useSettings'
import { NarrativePanel } from '../components/NarrativePanel'
import { Sidebar } from '../components/Sidebar'

interface GamePageProps {
  provider: LlmProvider
  module: ModuleData
  initialState: GameState
  initialChatHistory: ChatMessage[]
  saveId: string
  language?: string
  imageConfig?: { apiKey: string; model: string; enabled: boolean }
  onExit: () => void
}

export function GamePage({ provider, module, initialState, initialChatHistory, saveId, language, imageConfig, onExit }: GamePageProps) {
  const engine = useGameEngine(provider, module, language, imageConfig)
  const [manualRolls, setManualRolls] = useState<RollResult[]>([])

  // Start game on mount, only auto-run first turn if no existing history
  const startedRef = useRef(false)
  useEffect(() => {
    if (startedRef.current) return
    startedRef.current = true
    engine.startGame(initialState, saveId, initialChatHistory)
    if (initialChatHistory.length === 0) {
      setTimeout(() => {
        engine.runTurn()
      }, 100)
    }
  }, [])

  // Collect rolls from chat history
  const allRolls = useMemo(
    () => engine.chatHistory.filter((m) => m.rollResult).map((m) => m.rollResult!),
    [engine.chatHistory],
  )

  const handleSubmit = useCallback(
    (message: string) => { engine.runTurn(message) },
    [engine.runTurn],
  )

  const humanChar = engine.gameState?.party.find((c) => c.isHuman)

  // Build avatar map from party characters
  const avatarMap = useMemo(() => {
    const map: Record<string, string> = {}
    if (engine.gameState) {
      for (const c of engine.gameState.party) {
        if (c.avatar) map[c.name] = c.avatar
      }
    }
    return map
  }, [engine.gameState])

  // Find the latest scene image from chat history
  const latestSceneImage = useMemo(() => {
    for (let i = engine.chatHistory.length - 1; i >= 0; i--) {
      if (engine.chatHistory[i].sceneImage) return engine.chatHistory[i].sceneImage
    }
    return null
  }, [engine.chatHistory])

  // Font size control
  const { settings, setSettings } = useSettings()
  const fontSize = settings.chatFontSize ?? 14

  if (!engine.gameState) return <div>Loading...</div>

  return (
    <div className="game-layout">
      <div className="game-main">
        {latestSceneImage && (
          <div className="scene-banner">
            <img src={latestSceneImage} alt="Scene" className="scene-banner-img" />
          </div>
        )}
        <NarrativePanel
          messages={engine.chatHistory}
          waitingForHuman={engine.waitingForHuman}
          isProcessing={engine.isProcessing}
          humanCharacterName={humanChar?.name}
          avatarMap={avatarMap}
          fontSize={fontSize}
          onSubmit={handleSubmit}
        />
      </div>
      <Sidebar
        gameState={engine.gameState}
        recentRolls={[...allRolls, ...manualRolls]}
        onRoll={(result) => setManualRolls((prev) => [...prev, result])}
        onIntervene={(_characterId) => { /* TODO: wire intervention in a follow-up task */ }}
      />
      {engine.error && (
        <div style={{ padding: '12px 16px', background: 'rgba(231,76,60,0.1)', color: '#e74c3c', gridColumn: '1 / -1' }}>
          Error: {engine.error}
          <button style={{ marginLeft: 12, color: '#e74c3c', background: 'none', border: '1px solid #e74c3c', borderRadius: 4, padding: '4px 8px', cursor: 'pointer' }} onClick={() => engine.runTurn()}>Retry</button>
        </div>
      )}
      <div className="game-bottom-bar">
        <span>Turn {engine.gameState.turn} · {engine.gameState.phase}</span>
        <div className="bottom-bar-controls">
          <button
            className={`auto-play-btn ${engine.agentAuto ? 'auto-play-active' : ''}`}
            onClick={() => engine.toggleAgentAuto(!engine.agentAuto)}
            title="AI plays your character"
          >
            Agent: {engine.agentAuto ? 'ON' : 'OFF'}
          </button>
          <button
            className={`auto-play-btn ${engine.turnAuto ? 'auto-play-active' : ''}`}
            onClick={() => engine.toggleTurnAuto(!engine.turnAuto)}
            title="Automatically advance turns"
          >
            Auto Turn: {engine.turnAuto ? 'ON' : 'OFF'}
          </button>
          {!engine.turnAuto && !engine.isProcessing && (engine.agentAuto || !engine.waitingForHuman) && (
            <button
              className="next-turn-btn"
              onClick={() => engine.runTurn()}
            >
              Next Turn
            </button>
          )}
        </div>
        <div className="font-size-controls">
          <button className="font-size-btn" onClick={() => setSettings({ chatFontSize: Math.max(10, fontSize - 2) })}>A-</button>
          <span className="font-size-label">{fontSize}px</span>
          <button className="font-size-btn" onClick={() => setSettings({ chatFontSize: Math.min(24, fontSize + 2) })}>A+</button>
        </div>
        <span>{module.name}</span>
        <button className="exit-btn" onClick={onExit}>Exit</button>
      </div>
    </div>
  )
}
