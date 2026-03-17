import { useEffect, useCallback, useMemo, useState } from 'react'
import type { GameState, ModuleData, RollResult } from '../../types'
import type { LlmProvider } from '../../llm/types'
import { useGameEngine } from '../hooks/useGameEngine'
import { NarrativePanel } from '../components/NarrativePanel'
import { Sidebar } from '../components/Sidebar'

interface GamePageProps {
  provider: LlmProvider
  module: ModuleData
  initialState: GameState
  saveId: string
  onExit: () => void
}

export function GamePage({ provider, module, initialState, saveId, onExit }: GamePageProps) {
  const engine = useGameEngine(provider, module)
  const [manualRolls, setManualRolls] = useState<RollResult[]>([])

  // Start game on mount
  useEffect(() => {
    engine.startGame(initialState, saveId)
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

  if (!engine.gameState) return <div>Loading...</div>

  return (
    <div className="game-layout">
      <div className="game-main">
        <NarrativePanel
          messages={engine.chatHistory}
          waitingForHuman={engine.waitingForHuman}
          isProcessing={engine.isProcessing}
          humanCharacterName={humanChar?.name}
          onSubmit={handleSubmit}
        />
      </div>
      <Sidebar
        gameState={engine.gameState}
        recentRolls={[...allRolls, ...manualRolls]}
        onRoll={(result) => setManualRolls((prev) => [...prev, result])}
        onIntervene={(_characterId) => { /* TODO: wire intervention in a follow-up task */ }}
      />
      <div className="game-bottom-bar">
        <span>Turn {engine.gameState.turn} · {engine.gameState.phase}</span>
        <span>{module.name}</span>
        <button className="exit-btn" onClick={onExit}>Exit</button>
      </div>
    </div>
  )
}
