import { useState, useCallback, useRef } from 'react'
import type { GameState, ChatMessage, ModuleData } from '../../types'
import type { LlmProvider } from '../../llm/types'
import { resolveTurn } from '../../engine/turn-loop'
import { findTopK } from '../../rag/vector-store'
import { shouldCompress, compressHistory } from '../../agents/context'
import { SaveManager } from '../../state/persistence'

interface GameEngineState {
  gameState: GameState | null
  chatHistory: ChatMessage[]
  isProcessing: boolean
  waitingForHuman: boolean
  error: string | null
}

export function useGameEngine(provider: LlmProvider, module: ModuleData | null) {
  const [state, setState] = useState<GameEngineState>({
    gameState: null,
    chatHistory: [],
    isProcessing: false,
    waitingForHuman: false,
    error: null,
  })

  const saveManager = useRef(new SaveManager())
  const saveIdRef = useRef<string | null>(null)

  const startGame = useCallback((gameState: GameState, saveId: string) => {
    saveIdRef.current = saveId
    setState({
      gameState,
      chatHistory: [],
      isProcessing: false,
      waitingForHuman: false,
      error: null,
    })
  }, [])

  const runTurn = useCallback(async (humanMessage?: string) => {
    if (!state.gameState || !module) return

    setState((s) => ({ ...s, isProcessing: true, error: null }))

    try {
      let chatHistory = [...state.chatHistory]

      // Add human message if provided
      if (humanMessage) {
        const humanMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'human',
          characterName: state.gameState.party.find((c) => c.isHuman)?.name,
          content: humanMessage,
          timestamp: Date.now(),
        }
        chatHistory = [...chatHistory, humanMsg]
      }

      // Compress history if needed
      let gameState = { ...state.gameState }
      if (shouldCompress(chatHistory.length)) {
        const oldMessages = chatHistory.slice(0, chatHistory.length - 20)
        const summary = await compressHistory(oldMessages, provider)
        gameState = {
          ...gameState,
          historySummaries: [...gameState.historySummaries, summary],
        }
      }

      // RAG query based on current location + recent context
      const query = `${gameState.currentLocation} ${chatHistory.slice(-3).map((m) => m.content).join(' ')}`
      let ragChunks: string[] = []
      if (module.vectors.length > 0 && provider.embed) {
        const queryVector = (await provider.embed([query]))[0]
        const topK = findTopK(queryVector, module.vectors, 4)
        ragChunks = topK.map((r) => module.chunks[r.index].text)
      }

      const result = await resolveTurn({
        provider,
        gameState,
        system: module.system,
        chatHistory,
        ragChunks,
      })

      const newHistory = [...chatHistory, ...result.messages]

      // Auto-save
      if (saveIdRef.current) {
        await saveManager.current.update(saveIdRef.current, {
          gameState: result.newState,
          chatHistory: newHistory,
        })
      }

      setState({
        gameState: result.newState,
        chatHistory: newHistory,
        isProcessing: false,
        waitingForHuman: result.waitingForHuman,
        error: null,
      })
    } catch (err) {
      setState((s) => ({
        ...s,
        isProcessing: false,
        error: err instanceof Error ? err.message : 'Unknown error',
      }))
    }
  }, [state.gameState, state.chatHistory, module, provider])

  return { ...state, startGame, runTurn }
}
