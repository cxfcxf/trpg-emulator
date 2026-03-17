// src/types/index.ts

// === Characters ===

export interface Character {
  name: string
  role: string
  stats: Record<string, number>
  backstory: string
  personality?: string
  rawText?: string
  avatar?: string
}

export interface CharacterState extends Character {
  id: string
  hp: number
  maxHp: number
  ac: number
  conditions: string[]
  inventory: string[]
  isHuman: boolean
}

// === Dice ===

export interface RollRequest {
  character: string
  check: string
  expression: string
}

export interface RollResult {
  expression: string
  rolls: number[][]
  kept: number[]
  modifier: number
  total: number
}

// === Chat ===

export interface ChatMessage {
  id: string
  role: 'dm' | 'player' | 'human' | 'system'
  characterName?: string
  content: string
  rollResult?: RollResult
  sceneImage?: string
  timestamp: number
}

// === Game State ===

export interface GameState {
  sessionId: string
  moduleId: string
  currentLocation: string
  turn: number
  phase: 'exploration' | 'combat' | 'dialogue' | 'rest'
  party: CharacterState[]
  npcsEncountered: NpcRecord[]
  plotFlags: Record<string, boolean>
  combatState?: CombatState
  historySummaries: string[]
}

export interface CombatState {
  initiativeOrder: string[]
  currentTurn: number
  round: number
}

export interface NpcRecord {
  name: string
  disposition: string
  lastInteractionSummary: string
}

export type GameStateUpdate =
  | { type: 'setLocation'; location: string }
  | { type: 'setPhase'; phase: GameState['phase'] }
  | { type: 'updateCharacter'; characterId: string; changes: Partial<CharacterState> }
  | { type: 'addNpc'; npc: NpcRecord }
  | { type: 'updateNpc'; name: string; changes: Partial<NpcRecord> }
  | { type: 'setPlotFlag'; flag: string; value: boolean }
  | { type: 'setCombatState'; combatState: CombatState }
  | { type: 'clearCombatState' }

// === Agent Responses ===

export interface DmResponse {
  narration: string
  rollRequests?: RollRequest[]
  stateUpdates?: GameStateUpdate[]
  imagePrompt?: string
}

export interface PlayerResponse {
  action: string
  dialogue?: string
}

// === Module ===

export interface Chunk {
  text: string
  pageNumber: number
  chunkIndex: number
  sectionHeading: string | null
}

export interface ModuleData {
  id: string
  name: string
  system: string
  totalPages: number
  chunks: Chunk[]
  vectors: Float32Array[]
  characters: Character[]
  createdAt: number
}

// === Persistence ===

export interface SaveSlot {
  id: string
  name: string
  moduleId: string
  gameState: GameState
  chatHistory: ChatMessage[]
  characters: Character[]
  lastPlayed: number
  createdAt: number
}
