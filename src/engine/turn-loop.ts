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
}

interface TurnResult {
  messages: ChatMessage[]
  newState: GameState
  waitingForHuman: boolean
}

export async function resolveTurn(input: TurnInput): Promise<TurnResult> {
  const { provider, system, chatHistory, ragChunks, language } = input
  let state = { ...input.gameState }
  const newMessages: ChatMessage[] = []

  // 1. DM narrates
  const dmResponse = await callDmAgent({
    provider,
    gameState: state,
    system,
    recentHistory: chatHistory,
    ragChunks,
    language,
  })

  newMessages.push({
    id: crypto.randomUUID(),
    role: 'dm',
    characterName: 'Dungeon Master',
    content: dmResponse.narration,
    timestamp: Date.now(),
  })

  // 2. Start image generation in parallel (only for new locations)
  const imgCfg = input.imageConfig
  const newLocation = dmResponse.stateUpdates?.find((u) => u.type === 'setLocation')
  const locationAlreadyImaged = newLocation && input.imagedLocations?.has((newLocation as { location: string }).location)
  const shouldGenerateImage = dmResponse.imagePrompt && imgCfg?.enabled && imgCfg.apiKey && !locationAlreadyImaged
  const imagePromise = shouldGenerateImage
    ? generateSceneImage(imgCfg!.apiKey, dmResponse.imagePrompt!, imgCfg!.model)
    : Promise.resolve(undefined)

  // 3. Resolve any roll requests
  if (dmResponse.rollRequests) {
    for (const req of dmResponse.rollRequests) {
      const result = roll(req.expression)
      newMessages.push({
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

  // 5. AI players act (skip human)
  let waitingForHuman = false
  const playerPromises: Promise<void>[] = []

  for (const character of state.party) {
    if (character.isHuman) {
      waitingForHuman = true
      continue
    }

    playerPromises.push(
      callPlayerAgent({
        provider,
        character,
        gameState: state,
        system,
        recentHistory: [...chatHistory, ...newMessages],
        language,
      })
        .then((playerResponse) => {
          let content = playerResponse.action
          if (playerResponse.dialogue) {
            content += ` "${playerResponse.dialogue}"`
          }
          newMessages.push({
            id: crypto.randomUUID(),
            role: 'player',
            characterName: character.name,
            content,
            timestamp: Date.now(),
          })
        })
        .catch(() => {
          newMessages.push({
            id: crypto.randomUUID(),
            role: 'player',
            characterName: character.name,
            content: `(${character.name} hesitates)`,
            timestamp: Date.now(),
          })
        }),
    )
  }

  // Wait for all AI players AND image generation in parallel
  const [sceneImage] = await Promise.all([
    imagePromise,
    ...playerPromises,
  ])

  // Attach image to DM message if generated
  if (sceneImage) {
    const dmMessage = newMessages.find((m) => m.role === 'dm')
    if (dmMessage) {
      dmMessage.sceneImage = sceneImage
    }
  }

  state = { ...state, turn: state.turn + 1 }

  return { messages: newMessages, newState: state, waitingForHuman }
}
