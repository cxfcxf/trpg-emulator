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

interface ImageConfig { apiKey: string; model: string; enabled: boolean }

export function useGameEngine(provider: LlmProvider, module: ModuleData | null, language?: string, imageConfig?: ImageConfig) {
  const [state, setState] = useState<GameEngineState>({
    gameState: null,
    chatHistory: [],
    isProcessing: false,
    waitingForHuman: false,
    error: null,
  })

  // Use refs so runTurn always reads the latest values
  const gameStateRef = useRef<GameState | null>(null)
  const chatHistoryRef = useRef<ChatMessage[]>([])
  const saveManager = useRef(new SaveManager())
  const saveIdRef = useRef<string | null>(null)
  const imagedLocationsRef = useRef<Set<string>>(new Set())
  const agentAutoRef = useRef(false)
  const turnAutoRef = useRef(false)
  const [agentAuto, setAgentAuto] = useState(false)
  const [turnAuto, setTurnAuto] = useState(false)

  const startGame = useCallback((gameState: GameState, saveId: string, existingHistory: ChatMessage[] = []) => {
    saveIdRef.current = saveId
    gameStateRef.current = gameState
    chatHistoryRef.current = existingHistory
    setState({
      gameState,
      chatHistory: existingHistory,
      isProcessing: false,
      waitingForHuman: existingHistory.length > 0,
      error: null,
    })
  }, [])

  const runTurn = useCallback(async (humanMessage?: string) => {
    const currentGameState = gameStateRef.current
    if (!currentGameState || !module) return

    setState((s) => ({ ...s, isProcessing: true, error: null }))

    try {
      let chatHistory = [...chatHistoryRef.current]

      // Add human message if provided
      if (humanMessage) {
        const humanMsg: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'human',
          characterName: currentGameState.party.find((c) => c.isHuman)?.name,
          content: humanMessage,
          timestamp: Date.now(),
        }
        chatHistory = [...chatHistory, humanMsg]
      }

      // Compress history if needed
      let gameState = { ...currentGameState }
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

      // Stream messages to UI as they arrive
      const streamedHistory = [...chatHistory]
      const onMessage = (msg: ChatMessage) => {
        // Check if message already exists (re-emit for image update)
        const existingIdx = streamedHistory.findIndex((m) => m.id === msg.id)
        if (existingIdx >= 0) {
          streamedHistory[existingIdx] = msg
        } else {
          streamedHistory.push(msg)
        }
        chatHistoryRef.current = [...streamedHistory]
        setState((s) => ({ ...s, chatHistory: [...streamedHistory] }))
      }

      const result = await resolveTurn({
        provider,
        gameState,
        system: module.system,
        chatHistory,
        ragChunks,
        language,
        imageConfig,
        imagedLocations: imagedLocationsRef.current,
        autoPlay: agentAutoRef.current,
        onMessage,
      })

      // Track locations that got images so we don't regenerate
      if (result.newState.currentLocation) {
        const dmMsg = result.messages.find((m) => m.role === 'dm' && m.sceneImage)
        if (dmMsg) {
          imagedLocationsRef.current.add(result.newState.currentLocation)
        }
      }

      const newHistory = [...streamedHistory]

      // Update refs
      gameStateRef.current = result.newState
      chatHistoryRef.current = newHistory

      // Auto-save
      if (saveIdRef.current) {
        await saveManager.current.update(saveIdRef.current, {
          gameState: result.newState,
          chatHistory: newHistory,
        })
      }

      const isWaiting = result.waitingForHuman && !agentAutoRef.current

      setState({
        gameState: result.newState,
        chatHistory: newHistory,
        isProcessing: false,
        waitingForHuman: isWaiting,
        error: null,
      })

      // Turn auto: if not waiting for human input, auto-advance to next turn
      if (turnAutoRef.current && !isWaiting) {
        setTimeout(() => runTurn(), 500)
      }
    } catch (err) {
      setState((s) => ({
        ...s,
        isProcessing: false,
        error: err instanceof Error ? err.message : 'Unknown error',
      }))
    }
  }, [module, provider, language, imageConfig])

  const toggleAgentAuto = useCallback((enabled: boolean) => {
    agentAutoRef.current = enabled
    setAgentAuto(enabled)
  }, [])

  const toggleTurnAuto = useCallback((enabled: boolean) => {
    turnAutoRef.current = enabled
    setTurnAuto(enabled)
    // If enabling and not currently processing, kick off next turn
    if (enabled && !state.isProcessing) {
      setTimeout(() => runTurn(), 100)
    }
  }, [runTurn, state.isProcessing])

  return { ...state, startGame, runTurn, agentAuto, turnAuto, toggleAgentAuto, toggleTurnAuto }
}
