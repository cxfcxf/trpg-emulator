# TRPG Emulator — Design Specification

## Overview

A browser-based TTRPG session emulator. Upload an adventure module PDF, and the system ingests it, spins up a DM agent and 3 AI player agents, and runs a full tabletop session with you as the 4th player. System-agnostic — works with D&D 5e, Call of Cthulhu, or any TTRPG system the module uses.

**Stack:** Vite + TypeScript + React, fully client-side SPA (no backend).

## Architecture

```
┌─────────────────────────────────────────────┐
│                   UI Layer                   │
│  (VTT-lite: Narrative, Sidebar, Dice Tray)  │
├─────────────────────────────────────────────┤
│              Game Engine Layer               │
│  (Turn loop, initiative, pause/intervene)    │
├──────────┬──────────┬───────────────────────┤
│  Agent   │  Dice    │   Game State          │
│  System  │  Engine  │   Manager             │
│ (DM + 3  │ (parse & │  (JSON blob,          │
│  players)│  roll)   │   IndexedDB saves)    │
├──────────┴──────────┴───────────────────────┤
│              RAG Layer                       │
│  (PDF ingest, chunking, embeddings,         │
│   vector search via IndexedDB)              │
├─────────────────────────────────────────────┤
│           LLM Provider Layer                │
│  (Configurable: Gemini, Claude, OpenAI)     │
└─────────────────────────────────────────────┘
```

## Module Ingestion & RAG

### PDF Parsing Pipeline

1. User uploads a PDF via file picker.
2. `pdf.js` extracts text page by page, preserving page numbers as metadata.
3. Text is split into chunks (~2000 characters each, roughly ~500 tokens) with ~200-character overlap to avoid cutting mid-sentence. Character count is used as a proxy for tokens — no tokenizer needed client-side.
4. Each chunk gets metadata: `{ pageNumber, chunkIndex, sectionHeading }`. Section headings detected heuristically (large font / bold / all-caps lines).

### Embedding & Storage

- Chunks embedded via the configured LLM provider's embedding API (e.g., Gemini `text-embedding-004`).
- Stored in IndexedDB: one object store for chunks (text + metadata), one for vectors.
- Cosine similarity search at query time. Top-k retrieval (k=3–5 chunks) per DM query.
- No external vector DB — all in-browser. Brute-force scan over all vectors is acceptable for expected module sizes (up to ~1000 chunks for a 300-page module). For typical modules (50–100 pages, 200–400 chunks), this takes <10ms in modern browsers.

### Character Extraction

- After chunking, an LLM call scans all chunks for pre-made characters. Chunks are batched into groups of ~10 pages worth of content per call to keep prompt size manageable. If no characters are found, the system auto-generates a party appropriate to the detected game system.
- Prompt: "Extract any pre-generated player characters from this text. Return JSON with name, class/role, stats, backstory, or empty array if none found."
- Extracted characters stored in the module's metadata in IndexedDB.

### Module Data Model

```typescript
interface ModuleData {
  id: string
  name: string
  system: string              // "D&D 5e", "Call of Cthulhu", etc. (LLM-detected)
  totalPages: number
  chunks: Chunk[]
  vectors: Float32Array[]
  characters: Character[]     // pre-made, if any
  createdAt: number
}

interface Chunk {
  text: string
  pageNumber: number
  chunkIndex: number
  sectionHeading: string | null
}

// Character as extracted from the module or created by the user (template)
interface Character {
  name: string
  role: string                  // system-agnostic: "Fighter", "Investigator", "Scoundrel", etc.
  stats: Record<string, number>
  backstory: string
  personality?: string
  rawText?: string              // original text from module, for reference
}

// CharacterState is created from a Character at session start, adding runtime fields.
// See Game State section for full definition.

interface ChatMessage {
  id: string
  role: 'dm' | 'player' | 'human' | 'system'  // who sent it
  characterName?: string
  content: string
  rollResult?: RollResult       // if this message includes a dice roll
  timestamp: number
}
```

## Agent System

### Agent Architecture

Each agent (1 DM + 3 players) is a stateless function. Each call is a fresh LLM request with a constructed prompt — no persistent threads.

```typescript
interface AgentContext {
  systemPrompt: string          // role definition
  gameState: GameState          // current state JSON
  recentHistory: ChatMessage[]  // last ~20 messages (sliding window)
  ragChunks?: string[]          // DM only: retrieved module content
  character?: Character         // players only: their character sheet
}
```

### DM Agent

- System prompt establishes it as the game master for the detected TTRPG system.
- Each turn receives: game state + RAG chunks relevant to current situation + recent chat history.
- Decides: narration, NPC dialogue, what checks to call for, encounter resolution.
- Outputs structured JSON:
  ```typescript
  interface DmResponse {
    narration: string
    rollRequests?: RollRequest[]
    stateUpdates?: GameStateUpdate[]
  }

  // Explicit update operations instead of partial merge
  type GameStateUpdate =
    | { type: 'setLocation'; location: string }
    | { type: 'setPhase'; phase: GameState['phase'] }
    | { type: 'updateCharacter'; characterId: string; changes: Partial<CharacterState> }
    | { type: 'addNpc'; npc: NpcRecord }
    | { type: 'updateNpc'; name: string; changes: Partial<NpcRecord> }
    | { type: 'setPlotFlag'; flag: string; value: boolean }
    | { type: 'setCombatState'; combatState: GameState['combatState'] }
    | { type: 'clearCombatState' }
  ```
- Game engine applies updates sequentially: narration → chat, rolls → dice engine, state updates → game state. Each update operation targets a specific part of the state, avoiding ambiguous deep merges.
- **Structured output enforcement:** DM prompts include the JSON schema and an explicit instruction to respond only in that format. If the response isn't valid JSON, retry once with a nudge (see Error Handling). LLM providers that support structured output mode (Gemini, OpenAI) should use it.
- **Invalid state updates:** If a `GameStateUpdate` references a non-existent entity (unknown `characterId`, NPC name not found), the update is silently skipped and logged to the browser console. The game continues — the DM will self-correct on the next turn when it sees the unchanged state.

### Player Agents

- Each has a system prompt with their character's personality, stats, and goals.
- Receives: game state + recent history + their character sheet.
- Outputs:
  ```typescript
  interface PlayerResponse {
    action: string
    dialogue?: string
  }
  ```
- Personality seeded from character backstory + a short trait prompt (e.g., "cautious and analytical" vs "reckless and loud").

### Turn Loop

1. DM narrates and requests actions/rolls.
2. Game engine determines turn order (initiative in combat, free-form in exploration).
3. Each player agent acts in order — autonomous by default.
4. **Human player's turn:** UI prompts for input, game pauses until you type.
5. **Intervention:** At any point, click an AI player's name to pause and override their next action.
6. DM resolves the round, updates state, loops.

### Error Handling

LLM calls can fail (rate limits, network errors, malformed JSON). Strategy:
- **Retry with backoff:** Up to 3 retries with exponential backoff (1s, 2s, 4s) for transient errors (429, 500, network).
- **JSON parse failures:** If the LLM returns invalid JSON, retry once with a "please respond in valid JSON" nudge appended to the prompt.
- **UI feedback:** Show a non-blocking toast ("Retrying DM response..."). If all retries fail, pause the game and show an error with a "Retry" button.
- **Player agent failures:** If one AI player fails, skip their turn with a "(Thorin hesitates)" message and continue. The game shouldn't halt for a single player agent failure.

### Context Window Management

- Sliding window of ~20 recent messages keeps prompt size bounded.
- **Compression trigger:** Before each DM turn, if message count exceeds 20, the oldest messages beyond the window are compressed into a 2–3 sentence summary via an LLM call. The summary is appended to `gameState.historySummaries`.
- **Prompt construction:** Agent prompts include `historySummaries` (joined as a paragraph) before `recentHistory`, giving agents both long-term context and recent detail.
- DM context per turn: ~2,500 tokens (RAG) + ~500 tokens (game state) + ~3,000 tokens (history + summaries).
- Player agents get less context (no RAG chunks) — cheap and fast calls.
- Agent calls within a round are sequential (DM first, then players in order) to avoid race conditions on game state.

## Dice Engine

### Parser & Roller

System-agnostic. Supports arbitrary dice expressions:

```typescript
// Supported expressions:
// "d20"         — single die
// "3d6+2"       — multiple dice + modifier
// "d100"        — percentile
// "2d20kh1"     — roll 2d20, keep highest (advantage)
// "2d20kl1"     — roll 2d20, keep lowest (disadvantage)
// "4d6dl1"      — roll 4d6, drop lowest (stat generation)
// "d8+d6+3"     — mixed dice + modifier

interface RollRequest {
  character: string
  check: string
  expression: string
}

interface RollResult {
  expression: string
  rolls: number[][]       // individual die results per group
  kept: number[]          // after keep/drop
  modifier: number
  total: number
}
```

### Integration

- DM requests rolls as structured data: `{ character: "Thorin", check: "Perception", expression: "d20+3" }`.
- Game engine runs the roll via the dice engine. Uses `crypto.getRandomValues` for randomness.
- Result injected into chat and the DM's next context.
- The DM never decides roll outcomes — dice engine is the source of truth.

## Game State & Persistence

### Game State Model

```typescript
interface GameState {
  sessionId: string
  moduleId: string
  currentLocation: string
  turn: number
  phase: 'exploration' | 'combat' | 'dialogue' | 'rest'
  party: CharacterState[]
  npcsEncountered: NpcRecord[]
  plotFlags: Record<string, boolean>
  combatState?: {
    initiativeOrder: string[]
    currentTurn: number
    round: number
  }
  historySummaries: string[]
}

interface NpcRecord {
  name: string
  disposition: string
  lastInteractionSummary: string
}

// Created from a Character at session start. Inherits all Character fields
// and adds runtime game state.
interface CharacterState extends Character {
  id: string
  hp: number
  maxHp: number
  ac: number
  conditions: string[]
  inventory: string[]
  isHuman: boolean
}
```

The DM maintains game state. After each round, the DM returns `stateUpdates` as part of its structured output. The game engine merges these into the state.

### Save System

```typescript
interface SaveSlot {
  id: string
  name: string
  moduleId: string
  gameState: GameState
  chatHistory: ChatMessage[]
  characters: Character[]
  lastPlayed: number
  createdAt: number
}
```

- All saves in IndexedDB, keyed by save slot ID.
- Auto-save after every DM turn (overwrite current slot).
- Manual "Save As" creates a new slot.
- Multiple concurrent adventures supported.
- Loading a save restores full state; DM picks up seamlessly from game state + recent history.

## UI Layout

### VTT-Lite Game Screen

Two-column layout:

**Left — Narrative Panel:**
- Scrolling log of DM narration, player actions, dice roll results.
- Each agent has a color-coded border and label.
- Dice rolls displayed inline with full breakdown (individual dice, modifiers, total).
- Player input area at the bottom, highlighted when it's your turn.

**Right — Sidebar:**
- **Party panel:** All 4 characters with HP, AC, key stats. Human player highlighted.
- **Location:** Current location name and context.
- **Dice tray:** Quick-roll buttons (d4–d100) + custom expression input. Recent roll history.
- **Intervene button:** Pause and take control of an AI player's next action.

**Bottom bar:** Turn counter, game phase, module name, auto-save indicator.

### Other Screens

**Home / Dashboard:**
- List of saved games (click to resume).
- "New Adventure" button.

**Module Upload Flow:**
1. File picker for PDF.
2. Progress indicator (parsing → chunking → embedding).
3. LLM detects game system, extracts pre-made characters.
4. Character selection screen:
   - If pre-made characters found: displayed as cards. Click one to claim as yours, remaining assigned to AI.
   - "Create Custom" option: simple form with name, role, key stats (system-appropriate, detected from module), and a backstory text field. An "Auto-fill" button uses the LLM to generate stats/backstory based on name and role.
   - If no pre-made characters: all 4 characters are generated by the LLM for the detected system. You can edit yours before starting.
5. Name the save → enter game session.

**Settings:**
- LLM provider config (API key, model selection).
- Embedding model selection.
- Game preferences (auto-save interval, AI player autonomy level).

## LLM Provider Layer

Configurable provider with a common interface:

```typescript
interface LlmProvider {
  chat(messages: Message[], options?: ChatOptions): Promise<string>
  supportsEmbedding: boolean
  embed?(texts: string[]): Promise<Float32Array[]>  // batch embedding
}

interface ChatOptions {
  temperature?: number        // default 0.7 for narration, 0.3 for structured output
  maxTokens?: number
  jsonMode?: boolean          // use provider's structured output mode if available
}
```

**Provider capabilities:** Not all providers offer embeddings. Claude has no embedding API. The system supports split configuration:
- **Chat provider:** Any supported provider (Gemini, Claude, OpenAI) — used for DM/player agents.
- **Embedding provider:** Must support embeddings (Gemini or OpenAI) — used during module ingestion only.

Default: Gemini 2.5 Flash for chat, Gemini `text-embedding-004` for embeddings. Provider and API keys configured in settings, stored in `localStorage`. Batch embedding calls use concurrency of 5 to avoid rate limits while keeping ingestion fast.

## Key Dependencies

| Package | Purpose |
|---------|---------|
| `react` + `react-dom` | UI framework |
| `pdfjs-dist` | PDF text extraction |
| `idb` | Promise-based IndexedDB wrapper (~2KB) |
| No UI library | Custom CSS, keep it light |

## Non-Goals (v1)

- No maps, tokens, or visual battle grids.
- No multiplayer (single human player only).
- No voice/TTS for agents.
- No module editing or homebrew authoring tools.
- No full knowledge graph — vector search + game state JSON is sufficient.
