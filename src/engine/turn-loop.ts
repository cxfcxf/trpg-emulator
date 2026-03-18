import type { GameState, ChatMessage } from '../types'
import type { LlmProvider } from '../llm/types'
import { callDmAgent } from '../agents/dm-agent'
import { callPlayerAgent } from '../agents/player-agent'
import { applyUpdates } from '../state/game-state'
import { roll } from '../dice'
import { generateSceneImage } from '../llm/image-gen'

interface TurnInput {
  provider: LlmProvider
  gameState: GameState
  system: string
  chatHistory: ChatMessage[]
  ragChunks: string[]
  language?: string
  imageConfig?: { apiKey: string; model: string; enabled: boolean }
  imagedLocations?: Set<string>
  autoPlay?: boolean
  onMessage?: (message: ChatMessage) => void
}

interface TurnResult {
  messages: ChatMessage[]
  newState: GameState
  waitingForHuman: boolean
}

export async function resolveTurn(input: TurnInput): Promise<TurnResult> {
  const { provider, system, chatHistory, ragChunks, language, onMessage } = input
  let state = { ...input.gameState }
  const newMessages: ChatMessage[] = []

  const emit = (msg: ChatMessage) => {
    newMessages.push(msg)
    onMessage?.(msg)
  }

  // 1. DM narrates
  const dmResponse = await callDmAgent({
    provider,
    gameState: state,
    system,
    recentHistory: chatHistory,
    ragChunks,
    language,
  })

  const dmMessage: ChatMessage = {
    id: crypto.randomUUID(),
    role: 'dm',
    characterName: 'Dungeon Master',
    content: dmResponse.narration,
    timestamp: Date.now(),
  }
  emit(dmMessage)

  // 2. Start image generation in parallel (only once per location)
  const imgCfg = input.imageConfig
  const locationUpdate = dmResponse.stateUpdates?.find((u) => u.type === 'setLocation')
  const effectiveLocation = locationUpdate ? (locationUpdate as { location: string }).location : state.currentLocation
  const locationAlreadyImaged = input.imagedLocations?.has(effectiveLocation)
  const shouldGenerateImage = dmResponse.imagePrompt && imgCfg?.enabled && imgCfg.apiKey && !locationAlreadyImaged
  const imagePromise = shouldGenerateImage
    ? generateSceneImage(imgCfg!.apiKey, dmResponse.imagePrompt!, imgCfg!.model)
    : Promise.resolve(undefined)

  // 3. Resolve any roll requests
  if (dmResponse.rollRequests) {
    for (const req of dmResponse.rollRequests) {
      const result = roll(req.expression)
      emit({
        id: crypto.randomUUID(),
        role: 'system',
        content: `${req.character} rolls ${req.check}: ${result.total} (${req.expression})`,
        rollResult: result,
        timestamp: Date.now(),
      })
    }
  }

  // 4. Apply state updates
  if (dmResponse.stateUpdates) {
    state = applyUpdates(state, dmResponse.stateUpdates)
  }

  // 5. Players act sequentially (like a real TTRPG turn order)
  let waitingForHuman = false

  for (const character of state.party) {
    if (character.isHuman && !input.autoPlay) {
      waitingForHuman = true
      continue
    }

    try {
      const playerResponse = await callPlayerAgent({
        provider,
        character,
        gameState: state,
        system,
        recentHistory: [...chatHistory, ...newMessages],
        language,
      })

      let content = playerResponse.action
      if (playerResponse.dialogue) {
        content += ` "${playerResponse.dialogue}"`
      }

      emit({
        id: crypto.randomUUID(),
        role: 'player',
        characterName: character.name,
        content,
        timestamp: Date.now(),
      })
    } catch {
      emit({
        id: crypto.randomUUID(),
        role: 'player',
        characterName: character.name,
        content: `(${character.name} hesitates)`,
        timestamp: Date.now(),
      })
    }
  }

  // Wait for image generation (was running in parallel with player actions)
  const sceneImage = await imagePromise

  // Attach image to DM message if generated
  if (sceneImage) {
    dmMessage.sceneImage = sceneImage
    onMessage?.(dmMessage) // Re-emit to trigger UI update with image
  }

  state = { ...state, turn: state.turn + 1 }

  return { messages: newMessages, newState: state, waitingForHuman }
}
