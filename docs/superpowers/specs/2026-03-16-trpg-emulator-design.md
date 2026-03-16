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
3. Text is split into chunks (~500 tokens each) with ~50-token overlap to avoid cutting mid-sentence.
4. Each chunk gets metadata: `{ pageNumber, chunkIndex, sectionHeading }`. Section headings detected heuristically (large font / bold / all-caps lines).

### Embedding & Storage

- Chunks embedded via the configured LLM provider's embedding API (e.g., Gemini `text-embedding-004`).
- Stored in IndexedDB: one object store for chunks (text + metadata), one for vectors.
- Cosine similarity search at query time. Top-k retrieval (k=3–5 chunks) per DM query.
- No external vector DB — all in-browser.

### Character Extraction

- After chunking, a one-shot LLM call scans the first ~10 pages for pre-made characters.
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
    stateUpdates?: Partial<GameState>
  }
  ```
- Game engine parses this: narration → chat, rolls → dice engine, state updates → game state.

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

### Context Window Management

- Sliding window of ~20 recent messages keeps prompt size bounded.
- Every 20 messages, an LLM call compresses older messages into a 2–3 sentence summary prepended to history.
- DM context per turn: ~2,500 tokens (RAG) + ~500 tokens (game state) + ~3,000 tokens (history).
- Player agents get less context (no RAG chunks) — cheap and fast calls.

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

interface CharacterState {
  id: string
  name: string
  class: string
  hp: number
  maxHp: number
  ac: number
  stats: Record<string, number>
  conditions: string[]
  inventory: string[]
  backstory: string
  isHuman: boolean
  personality?: string      // AI players only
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
4. Character selection: pick yours from available, or create custom. Remaining slots filled by AI.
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
  embed(text: string): Promise<Float32Array>
}
```

Implementations for Gemini, Claude, and OpenAI. Default: Gemini 2.5 Flash (cheap, fast, good for multi-agent). Provider and API key configured in settings, stored in `localStorage`.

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
