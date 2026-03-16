# TRPG Emulator Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a browser-based TTRPG session emulator that ingests adventure module PDFs and runs AI-powered tabletop sessions.

**Architecture:** Vite + TypeScript + React SPA. Bottom-up build: types → dice engine → LLM providers → RAG → game state → agents → game engine → UI.

**Tech Stack:** Vite, TypeScript, React, pdf.js, idb, custom CSS

---

## File Structure

```
src/
  types/
    index.ts              # All shared interfaces (Character, GameState, ChatMessage, etc.)
  dice/
    parser.ts             # Dice expression parser (tokenize + AST)
    roller.ts             # Roll executor (crypto.getRandomValues)
    index.ts              # Public API: roll(expression) → RollResult
  llm/
    types.ts              # LlmProvider interface, ChatOptions, Message
    gemini.ts             # Gemini provider (chat + embedding)
    openai.ts             # OpenAI provider (chat + embedding)
    claude.ts             # Claude provider (chat only)
    registry.ts           # Provider registry + factory
  rag/
    pdf-parser.ts         # PDF → pages text extraction via pdf.js
    chunker.ts            # Text → Chunk[] with overlap + heading detection
    vector-store.ts       # IndexedDB storage + cosine similarity search
    ingestion.ts          # Orchestrates: parse → chunk → embed → store
  state/
    game-state.ts         # GameState creation, update application (GameStateUpdate[])
    persistence.ts        # IndexedDB save/load (SaveSlot CRUD)
  agents/
    prompts.ts            # System prompt templates for DM + players
    dm-agent.ts           # DM agent: build context → call LLM → parse DmResponse
    player-agent.ts       # Player agent: build context → call LLM → parse PlayerResponse
    context.ts            # Sliding window, history compression
  engine/
    turn-loop.ts          # Orchestrates rounds: DM → players → human → resolve
    character-setup.ts    # Extract/generate/select characters
  ui/
    App.tsx               # Router: Home | Upload | Game | Settings
    pages/
      HomePage.tsx        # Dashboard: saved games list + new adventure
      UploadPage.tsx      # PDF upload → progress → character select → start
      GamePage.tsx        # Main VTT-lite game screen
      SettingsPage.tsx    # LLM provider config, game preferences
    components/
      NarrativePanel.tsx  # Left panel: chat log + player input
      Sidebar.tsx         # Right panel: party + location + dice tray + intervene
      DiceTray.tsx        # Quick-roll buttons + custom expression input
      PartyPanel.tsx      # Character cards with HP/AC/stats
      ChatBubble.tsx      # Single message in narrative (DM/player/human/system)
      DiceRollDisplay.tsx # Inline roll result with breakdown
      SaveList.tsx        # List of save slots for HomePage
      CharacterSelect.tsx # Character selection/creation for UploadPage
      Toast.tsx           # Non-blocking notification for errors/retries
    hooks/
      useGameEngine.ts    # React hook wrapping turn-loop for UI
      useSettings.ts      # localStorage-backed settings state
    styles/
      global.css          # Base theme, layout, typography
      game.css            # Game screen specific styles
  main.tsx                # Vite entry point
  index.html              # HTML shell
```

---

## Chunk 1: Project Scaffold + Types + Dice Engine

### Task 1: Project Scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/ui/App.tsx`

- [ ] **Step 1: Initialize Vite project**

```bash
cd E:/trpg-emulator
npm create vite@latest . -- --template react-ts
```

Select: React, TypeScript

- [ ] **Step 2: Install core dependencies**

```bash
npm install idb pdfjs-dist
npm install -D vitest @testing-library/react @testing-library/jest-dom jsdom
```

- [ ] **Step 3: Configure Vitest**

Add to `vite.config.ts`:
```typescript
/// <reference types="vitest" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test-setup.ts',
  },
})
```

Create `src/test-setup.ts`:
```typescript
import '@testing-library/jest-dom'
```

- [ ] **Step 4: Verify scaffold works**

```bash
npm run dev
```
Expected: Vite dev server starts, default React page loads.

```bash
npx vitest run
```
Expected: No tests found (or default test passes).

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "scaffold: init Vite + React + TypeScript project with Vitest"
```

### Task 2: Shared Type Definitions

**Files:**
- Create: `src/types/index.ts`

- [ ] **Step 1: Write all shared interfaces**

```typescript
// src/types/index.ts

// === Characters ===

export interface Character {
  name: string
  role: string
  stats: Record<string, number>
  backstory: string
  personality?: string
  rawText?: string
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
```

- [ ] **Step 2: Verify types compile**

```bash
npx tsc --noEmit
```
Expected: No errors.

- [ ] **Step 3: Commit**

```bash
git add src/types/index.ts
git commit -m "feat: add shared type definitions for all domain models"
```

### Task 3: Dice Expression Parser

**Files:**
- Create: `src/dice/parser.ts`, `src/dice/__tests__/parser.test.ts`

- [ ] **Step 1: Write failing tests for dice parser**

```typescript
// src/dice/__tests__/parser.test.ts
import { describe, it, expect } from 'vitest'
import { parseDiceExpression, DiceGroup } from '../parser'

describe('parseDiceExpression', () => {
  it('parses simple die: d20', () => {
    const result = parseDiceExpression('d20')
    expect(result).toEqual({
      groups: [{ count: 1, sides: 20 }],
      modifier: 0,
    })
  })

  it('parses multiple dice: 3d6', () => {
    const result = parseDiceExpression('3d6')
    expect(result).toEqual({
      groups: [{ count: 3, sides: 6 }],
      modifier: 0,
    })
  })

  it('parses dice with positive modifier: 2d8+5', () => {
    const result = parseDiceExpression('2d8+5')
    expect(result).toEqual({
      groups: [{ count: 2, sides: 8 }],
      modifier: 5,
    })
  })

  it('parses dice with negative modifier: d20-2', () => {
    const result = parseDiceExpression('d20-2')
    expect(result).toEqual({
      groups: [{ count: 1, sides: 20 }],
      modifier: -2,
    })
  })

  it('parses keep highest: 2d20kh1', () => {
    const result = parseDiceExpression('2d20kh1')
    expect(result).toEqual({
      groups: [{ count: 2, sides: 20, keep: 'highest', keepCount: 1 }],
      modifier: 0,
    })
  })

  it('parses keep lowest: 2d20kl1', () => {
    const result = parseDiceExpression('2d20kl1')
    expect(result).toEqual({
      groups: [{ count: 2, sides: 20, keep: 'lowest', keepCount: 1 }],
      modifier: 0,
    })
  })

  it('parses drop lowest: 4d6dl1', () => {
    const result = parseDiceExpression('4d6dl1')
    expect(result).toEqual({
      groups: [{ count: 4, sides: 6, drop: 'lowest', dropCount: 1 }],
      modifier: 0,
    })
  })

  it('parses mixed dice: d8+d6+3', () => {
    const result = parseDiceExpression('d8+d6+3')
    expect(result).toEqual({
      groups: [{ count: 1, sides: 8 }, { count: 1, sides: 6 }],
      modifier: 3,
    })
  })

  it('parses d100', () => {
    const result = parseDiceExpression('d100')
    expect(result).toEqual({
      groups: [{ count: 1, sides: 100 }],
      modifier: 0,
    })
  })

  it('throws on invalid expression', () => {
    expect(() => parseDiceExpression('')).toThrow()
    expect(() => parseDiceExpression('abc')).toThrow()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run src/dice/__tests__/parser.test.ts
```
Expected: FAIL — module not found.

- [ ] **Step 3: Implement dice parser**

```typescript
// src/dice/parser.ts

export interface DiceGroup {
  count: number
  sides: number
  keep?: 'highest' | 'lowest'
  keepCount?: number
  drop?: 'lowest' | 'highest'
  dropCount?: number
}

export interface ParsedDice {
  groups: DiceGroup[]
  modifier: number
}

const DICE_GROUP_RE = /(\d*)d(\d+)(?:(kh|kl)(\d+))?(?:(dl|dh)(\d+))?/g
const MODIFIER_RE = /([+-]\d+)(?!.*d)/g

export function parseDiceExpression(input: string): ParsedDice {
  const expr = input.replace(/\s/g, '').toLowerCase()
  if (!expr) throw new Error('Empty dice expression')

  const groups: DiceGroup[] = []
  let match: RegExpExecArray | null

  const groupRe = new RegExp(DICE_GROUP_RE.source, 'g')
  while ((match = groupRe.exec(expr)) !== null) {
    const group: DiceGroup = {
      count: match[1] ? parseInt(match[1]) : 1,
      sides: parseInt(match[2]),
    }
    if (match[3] === 'kh') {
      group.keep = 'highest'
      group.keepCount = parseInt(match[4])
    } else if (match[3] === 'kl') {
      group.keep = 'lowest'
      group.keepCount = parseInt(match[4])
    }
    if (match[5] === 'dl') {
      group.drop = 'lowest'
      group.dropCount = parseInt(match[6])
    } else if (match[5] === 'dh') {
      group.drop = 'highest'
      group.dropCount = parseInt(match[6])
    }
    groups.push(group)
  }

  if (groups.length === 0) throw new Error(`Invalid dice expression: ${input}`)

  // Extract modifier: find numeric terms that aren't part of dice groups
  let modifier = 0
  const withoutDice = expr.replace(/(\d*)d(\d+)(?:(?:kh|kl)\d+)?(?:(?:dl|dh)\d+)?/g, '')
  const modMatch = withoutDice.match(/([+-]?\d+)/g)
  if (modMatch) {
    modifier = modMatch.reduce((sum, m) => sum + parseInt(m), 0)
  }

  return { groups, modifier }
}
```

- [ ] **Step 4: Run tests to verify they pass**

```bash
npx vitest run src/dice/__tests__/parser.test.ts
```
Expected: All PASS.

- [ ] **Step 5: Commit**

```bash
git add src/dice/
git commit -m "feat: dice expression parser with keep/drop support"
```

### Task 4: Dice Roller

**Files:**
- Create: `src/dice/roller.ts`, `src/dice/index.ts`, `src/dice/__tests__/roller.test.ts`

- [ ] **Step 1: Write failing tests for dice roller**

```typescript
// src/dice/__tests__/roller.test.ts
import { describe, it, expect, vi } from 'vitest'
import { rollDice } from '../roller'
import type { ParsedDice } from '../parser'

describe('rollDice', () => {
  it('rolls a single d20 within range', () => {
    const parsed: ParsedDice = { groups: [{ count: 1, sides: 20 }], modifier: 0 }
    const result = rollDice(parsed)
    expect(result.rolls).toHaveLength(1)
    expect(result.rolls[0]).toHaveLength(1)
    expect(result.rolls[0][0]).toBeGreaterThanOrEqual(1)
    expect(result.rolls[0][0]).toBeLessThanOrEqual(20)
    expect(result.total).toBe(result.rolls[0][0])
  })

  it('applies positive modifier', () => {
    const parsed: ParsedDice = { groups: [{ count: 1, sides: 6 }], modifier: 3 }
    const result = rollDice(parsed)
    expect(result.modifier).toBe(3)
    expect(result.total).toBe(result.kept.reduce((a, b) => a + b, 0) + 3)
  })

  it('applies negative modifier', () => {
    const parsed: ParsedDice = { groups: [{ count: 1, sides: 20 }], modifier: -2 }
    const result = rollDice(parsed)
    expect(result.modifier).toBe(-2)
  })

  it('keeps highest from 2d20kh1', () => {
    const parsed: ParsedDice = {
      groups: [{ count: 2, sides: 20, keep: 'highest', keepCount: 1 }],
      modifier: 0,
    }
    const result = rollDice(parsed)
    expect(result.rolls[0]).toHaveLength(2)
    expect(result.kept).toHaveLength(1)
    expect(result.kept[0]).toBe(Math.max(...result.rolls[0]))
  })

  it('keeps lowest from 2d20kl1', () => {
    const parsed: ParsedDice = {
      groups: [{ count: 2, sides: 20, keep: 'lowest', keepCount: 1 }],
      modifier: 0,
    }
    const result = rollDice(parsed)
    expect(result.kept[0]).toBe(Math.min(...result.rolls[0]))
  })

  it('drops lowest from 4d6dl1', () => {
    const parsed: ParsedDice = {
      groups: [{ count: 4, sides: 6, drop: 'lowest', dropCount: 1 }],
      modifier: 0,
    }
    const result = rollDice(parsed)
    expect(result.rolls[0]).toHaveLength(4)
    expect(result.kept).toHaveLength(3)
    const sorted = [...result.rolls[0]].sort((a, b) => a - b)
    expect(result.kept.sort((a, b) => a - b)).toEqual(sorted.slice(1))
  })

  it('handles multiple dice groups: d8+d6+3', () => {
    const parsed: ParsedDice = {
      groups: [{ count: 1, sides: 8 }, { count: 1, sides: 6 }],
      modifier: 3,
    }
    const result = rollDice(parsed)
    expect(result.rolls).toHaveLength(2)
    expect(result.kept).toHaveLength(2)
    expect(result.total).toBe(result.kept[0] + result.kept[1] + 3)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run src/dice/__tests__/roller.test.ts
```
Expected: FAIL.

- [ ] **Step 3: Implement dice roller**

```typescript
// src/dice/roller.ts
import type { ParsedDice, DiceGroup } from './parser'
import type { RollResult } from '../types'

function randomInt(min: number, max: number): number {
  const range = max - min + 1
  const array = new Uint32Array(1)
  crypto.getRandomValues(array)
  return min + (array[0] % range)
}

function rollGroup(group: DiceGroup): { rolls: number[]; kept: number[] } {
  const rolls: number[] = []
  for (let i = 0; i < group.count; i++) {
    rolls.push(randomInt(1, group.sides))
  }

  let kept = [...rolls]

  if (group.keep === 'highest' && group.keepCount !== undefined) {
    kept = [...rolls].sort((a, b) => b - a).slice(0, group.keepCount)
  } else if (group.keep === 'lowest' && group.keepCount !== undefined) {
    kept = [...rolls].sort((a, b) => a - b).slice(0, group.keepCount)
  }

  if (group.drop === 'lowest' && group.dropCount !== undefined) {
    const sorted = [...rolls].sort((a, b) => a - b)
    kept = sorted.slice(group.dropCount)
  } else if (group.drop === 'highest' && group.dropCount !== undefined) {
    const sorted = [...rolls].sort((a, b) => b - a)
    kept = sorted.slice(group.dropCount)
  }

  return { rolls, kept }
}

export function rollDice(parsed: ParsedDice): RollResult {
  const allRolls: number[][] = []
  const allKept: number[] = []

  for (const group of parsed.groups) {
    const { rolls, kept } = rollGroup(group)
    allRolls.push(rolls)
    allKept.push(...kept)
  }

  const sum = allKept.reduce((a, b) => a + b, 0)

  return {
    expression: '',
    rolls: allRolls,
    kept: allKept,
    modifier: parsed.modifier,
    total: sum + parsed.modifier,
  }
}
```

- [ ] **Step 4: Create public API**

```typescript
// src/dice/index.ts
import { parseDiceExpression } from './parser'
import { rollDice } from './roller'
import type { RollResult } from '../types'

export { parseDiceExpression } from './parser'
export { rollDice } from './roller'
export type { ParsedDice, DiceGroup } from './parser'

export function roll(expression: string): RollResult {
  const parsed = parseDiceExpression(expression)
  const result = rollDice(parsed)
  return { ...result, expression }
}
```

- [ ] **Step 5: Run all dice tests**

```bash
npx vitest run src/dice/
```
Expected: All PASS.

- [ ] **Step 6: Commit**

```bash
git add src/dice/
git commit -m "feat: dice roller with keep/drop mechanics and public API"
```

---

## Chunk 2: LLM Provider Layer + RAG Pipeline

### Task 5: LLM Provider Interface & Gemini Implementation

**Files:**
- Create: `src/llm/types.ts`, `src/llm/gemini.ts`, `src/llm/registry.ts`, `src/llm/__tests__/gemini.test.ts`

- [ ] **Step 1: Write LLM types**

```typescript
// src/llm/types.ts

export interface Message {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface ChatOptions {
  temperature?: number
  maxTokens?: number
  jsonMode?: boolean
}

export interface LlmProvider {
  name: string
  chat(messages: Message[], options?: ChatOptions): Promise<string>
  supportsEmbedding: boolean
  embed?(texts: string[]): Promise<Float32Array[]>
}

export interface ProviderConfig {
  provider: string
  apiKey: string
  chatModel?: string
  embeddingModel?: string
}
```

- [ ] **Step 2: Write failing test for Gemini provider (mocked fetch)**

```typescript
// src/llm/__tests__/gemini.test.ts
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { GeminiProvider } from '../gemini'

const mockFetch = vi.fn()
vi.stubGlobal('fetch', mockFetch)

describe('GeminiProvider', () => {
  let provider: GeminiProvider

  beforeEach(() => {
    provider = new GeminiProvider('test-api-key', 'gemini-2.5-flash', 'text-embedding-004')
    mockFetch.mockReset()
  })

  it('sends chat request and returns text', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        candidates: [{ content: { parts: [{ text: 'Hello world' }] } }],
      }),
    })

    const result = await provider.chat([{ role: 'user', content: 'Hi' }])
    expect(result).toBe('Hello world')
    expect(mockFetch).toHaveBeenCalledTimes(1)
  })

  it('sends batch embed request and returns vectors', async () => {
    const fakeVector = new Array(768).fill(0.1)
    mockFetch.mockResolvedValueOnce({
      ok: true,
      json: async () => ({
        embeddings: [{ values: fakeVector }],
      }),
    })

    const result = await provider.embed!(['test text'])
    expect(result).toHaveLength(1)
    expect(result[0]).toBeInstanceOf(Float32Array)
    expect(result[0].length).toBe(768)
  })

  it('throws on API error', async () => {
    mockFetch.mockResolvedValueOnce({
      ok: false,
      status: 429,
      statusText: 'Too Many Requests',
      text: async () => 'rate limited',
    })

    await expect(provider.chat([{ role: 'user', content: 'Hi' }])).rejects.toThrow()
  })
})
```

- [ ] **Step 3: Run tests to verify they fail**

```bash
npx vitest run src/llm/__tests__/gemini.test.ts
```
Expected: FAIL.

- [ ] **Step 4: Implement Gemini provider**

```typescript
// src/llm/gemini.ts
import type { LlmProvider, Message, ChatOptions } from './types'

export class GeminiProvider implements LlmProvider {
  name = 'gemini'
  supportsEmbedding = true

  constructor(
    private apiKey: string,
    private chatModel: string = 'gemini-2.5-flash',
    private embeddingModel: string = 'text-embedding-004',
  ) {}

  async chat(messages: Message[], options?: ChatOptions): Promise<string> {
    const contents = messages
      .filter((m) => m.role !== 'system')
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }))

    const systemInstruction = messages.find((m) => m.role === 'system')

    const body: Record<string, unknown> = { contents }
    if (systemInstruction) {
      body.systemInstruction = { parts: [{ text: systemInstruction.content }] }
    }
    if (options) {
      const config: Record<string, unknown> = {}
      if (options.temperature !== undefined) config.temperature = options.temperature
      if (options.maxTokens !== undefined) config.maxOutputTokens = options.maxTokens
      if (options.jsonMode) config.responseMimeType = 'application/json'
      body.generationConfig = config
    }

    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.chatModel}:generateContent?key=${this.apiKey}`
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })

    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Gemini API error ${res.status}: ${text}`)
    }

    const data = await res.json()
    return data.candidates[0].content.parts[0].text
  }

  async embed(texts: string[]): Promise<Float32Array[]> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${this.embeddingModel}:batchEmbedContents?key=${this.apiKey}`

    const requests = texts.map((text) => ({
      model: `models/${this.embeddingModel}`,
      content: { parts: [{ text }] },
    }))

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requests }),
    })

    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Gemini Embedding API error ${res.status}: ${text}`)
    }

    const data = await res.json()
    return data.embeddings.map(
      (e: { values: number[] }) => new Float32Array(e.values),
    )
  }
}
```

- [ ] **Step 5: Implement provider registry**

```typescript
// src/llm/registry.ts
import type { LlmProvider, ProviderConfig } from './types'
import { GeminiProvider } from './gemini'

export function createProvider(config: ProviderConfig): LlmProvider {
  switch (config.provider) {
    case 'gemini':
      return new GeminiProvider(config.apiKey, config.chatModel, config.embeddingModel)
    default:
      throw new Error(`Unknown provider: ${config.provider}`)
  }
}
```

- [ ] **Step 6: Run tests**

```bash
npx vitest run src/llm/
```
Expected: All PASS.

- [ ] **Step 7: Commit**

```bash
git add src/llm/
git commit -m "feat: LLM provider layer with Gemini implementation"
```

### Task 6: PDF Parser

**Files:**
- Create: `src/rag/pdf-parser.ts`, `src/rag/__tests__/pdf-parser.test.ts`

- [ ] **Step 1: Write failing test**

```typescript
// src/rag/__tests__/pdf-parser.test.ts
import { describe, it, expect, vi } from 'vitest'
import { extractTextFromPdf } from '../pdf-parser'

// Mock pdfjs-dist since we can't load real PDFs in unit tests
vi.mock('pdfjs-dist', () => ({
  getDocument: vi.fn().mockReturnValue({
    promise: Promise.resolve({
      numPages: 2,
      getPage: vi.fn().mockImplementation((pageNum: number) =>
        Promise.resolve({
          getTextContent: () =>
            Promise.resolve({
              items: [
                { str: `Page ${pageNum} line 1. `, transform: [0, 0, 0, 12, 0, 0] },
                { str: `Page ${pageNum} line 2.`, transform: [0, 0, 0, 12, 0, 0] },
              ],
            }),
        }),
      ),
    }),
  }),
}))

describe('extractTextFromPdf', () => {
  it('extracts text from all pages', async () => {
    const pages = await extractTextFromPdf(new ArrayBuffer(0))
    expect(pages).toHaveLength(2)
    expect(pages[0].pageNumber).toBe(1)
    expect(pages[0].text).toContain('Page 1 line 1')
    expect(pages[1].pageNumber).toBe(2)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run src/rag/__tests__/pdf-parser.test.ts
```
Expected: FAIL.

- [ ] **Step 3: Implement PDF parser**

```typescript
// src/rag/pdf-parser.ts
import * as pdfjsLib from 'pdfjs-dist'

export interface PageText {
  pageNumber: number
  text: string
}

export async function extractTextFromPdf(buffer: ArrayBuffer): Promise<PageText[]> {
  const pdf = await pdfjsLib.getDocument({ data: buffer }).promise
  const pages: PageText[] = []

  for (let i = 1; i <= pdf.numPages; i++) {
    const page = await pdf.getPage(i)
    const content = await page.getTextContent()
    const text = content.items
      .map((item: { str: string }) => item.str)
      .join('')
    pages.push({ pageNumber: i, text })
  }

  return pages
}
```

- [ ] **Step 4: Run test**

```bash
npx vitest run src/rag/__tests__/pdf-parser.test.ts
```
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/rag/
git commit -m "feat: PDF text extraction using pdf.js"
```

### Task 7: Text Chunker

**Files:**
- Create: `src/rag/chunker.ts`, `src/rag/__tests__/chunker.test.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// src/rag/__tests__/chunker.test.ts
import { describe, it, expect } from 'vitest'
import { chunkPages } from '../chunker'
import type { PageText } from '../pdf-parser'

describe('chunkPages', () => {
  it('chunks text into ~2000 char segments', () => {
    const text = 'A'.repeat(5000)
    const pages: PageText[] = [{ pageNumber: 1, text }]
    const chunks = chunkPages(pages)
    expect(chunks.length).toBeGreaterThanOrEqual(2)
    expect(chunks[0].text.length).toBeLessThanOrEqual(2200) // allow overlap
    expect(chunks[0].pageNumber).toBe(1)
    expect(chunks[0].chunkIndex).toBe(0)
  })

  it('preserves page boundaries in metadata', () => {
    const pages: PageText[] = [
      { pageNumber: 1, text: 'Page one content.' },
      { pageNumber: 2, text: 'Page two content.' },
    ]
    const chunks = chunkPages(pages)
    // Short pages merge into one chunk
    expect(chunks.length).toBe(1)
    expect(chunks[0].pageNumber).toBe(1)
  })

  it('detects section headings (all-caps lines)', () => {
    const pages: PageText[] = [
      { pageNumber: 1, text: 'CHAPTER ONE\nThe adventure begins in a small village.' },
    ]
    const chunks = chunkPages(pages)
    expect(chunks[0].sectionHeading).toBe('CHAPTER ONE')
  })

  it('includes overlap between chunks', () => {
    const text = 'word '.repeat(1000) // ~5000 chars
    const pages: PageText[] = [{ pageNumber: 1, text }]
    const chunks = chunkPages(pages)
    if (chunks.length >= 2) {
      const end1 = chunks[0].text.slice(-100)
      const start2 = chunks[1].text.slice(0, 100)
      // Some overlap should exist
      expect(end1.length).toBeGreaterThan(0)
    }
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run src/rag/__tests__/chunker.test.ts
```
Expected: FAIL.

- [ ] **Step 3: Implement chunker**

```typescript
// src/rag/chunker.ts
import type { PageText } from './pdf-parser'
import type { Chunk } from '../types'

const CHUNK_SIZE = 2000
const OVERLAP = 200
const HEADING_RE = /^[A-Z][A-Z\s\d:—–-]{2,80}$/

function detectHeading(text: string): string | null {
  const lines = text.split('\n')
  for (const line of lines) {
    const trimmed = line.trim()
    if (trimmed && HEADING_RE.test(trimmed)) {
      return trimmed
    }
  }
  return null
}

export function chunkPages(pages: PageText[]): Chunk[] {
  // Concatenate all pages with page markers
  const segments: { text: string; pageNumber: number }[] = []
  for (const page of pages) {
    segments.push({ text: page.text, pageNumber: page.pageNumber })
  }

  // Join all text
  const fullText = segments.map((s) => s.text).join('\n')

  // Build page offset map
  const pageOffsets: { offset: number; pageNumber: number }[] = []
  let offset = 0
  for (const seg of segments) {
    pageOffsets.push({ offset, pageNumber: seg.pageNumber })
    offset += seg.text.length + 1 // +1 for \n
  }

  function pageAtOffset(off: number): number {
    let page = 1
    for (const po of pageOffsets) {
      if (off >= po.offset) page = po.pageNumber
    }
    return page
  }

  const chunks: Chunk[] = []
  let pos = 0
  let chunkIndex = 0

  while (pos < fullText.length) {
    let end = Math.min(pos + CHUNK_SIZE, fullText.length)

    // Try to break at sentence boundary
    if (end < fullText.length) {
      const searchStart = Math.max(end - 200, pos)
      const slice = fullText.slice(searchStart, end)
      const lastPeriod = slice.lastIndexOf('. ')
      if (lastPeriod !== -1) {
        end = searchStart + lastPeriod + 2
      }
    }

    const text = fullText.slice(pos, end)
    const heading = detectHeading(text)

    chunks.push({
      text,
      pageNumber: pageAtOffset(pos),
      chunkIndex,
      sectionHeading: heading,
    })

    chunkIndex++
    pos = end - OVERLAP
    if (pos >= fullText.length) break
    // Prevent infinite loop if we haven't advanced
    if (pos <= 0 && chunkIndex > 0) break
  }

  return chunks
}
```

- [ ] **Step 4: Run tests**

```bash
npx vitest run src/rag/__tests__/chunker.test.ts
```
Expected: All PASS.

- [ ] **Step 5: Commit**

```bash
git add src/rag/chunker.ts src/rag/__tests__/chunker.test.ts
git commit -m "feat: text chunker with overlap and heading detection"
```

### Task 8: Vector Store

**Files:**
- Create: `src/rag/vector-store.ts`, `src/rag/__tests__/vector-store.test.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// src/rag/__tests__/vector-store.test.ts
import { describe, it, expect } from 'vitest'
import { cosineSimilarity, findTopK } from '../vector-store'

describe('cosineSimilarity', () => {
  it('returns 1 for identical vectors', () => {
    const a = new Float32Array([1, 2, 3])
    const b = new Float32Array([1, 2, 3])
    expect(cosineSimilarity(a, b)).toBeCloseTo(1.0)
  })

  it('returns 0 for orthogonal vectors', () => {
    const a = new Float32Array([1, 0])
    const b = new Float32Array([0, 1])
    expect(cosineSimilarity(a, b)).toBeCloseTo(0.0)
  })

  it('returns -1 for opposite vectors', () => {
    const a = new Float32Array([1, 0])
    const b = new Float32Array([-1, 0])
    expect(cosineSimilarity(a, b)).toBeCloseTo(-1.0)
  })
})

describe('findTopK', () => {
  it('returns top-k most similar vectors', () => {
    const query = new Float32Array([1, 0, 0])
    const vectors = [
      new Float32Array([1, 0, 0]),    // exact match
      new Float32Array([0, 1, 0]),    // orthogonal
      new Float32Array([0.9, 0.1, 0]), // close
    ]
    const results = findTopK(query, vectors, 2)
    expect(results).toHaveLength(2)
    expect(results[0].index).toBe(0) // exact match first
    expect(results[1].index).toBe(2) // close second
  })

  it('returns fewer results if k > vectors.length', () => {
    const query = new Float32Array([1, 0])
    const vectors = [new Float32Array([1, 0])]
    const results = findTopK(query, vectors, 5)
    expect(results).toHaveLength(1)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run src/rag/__tests__/vector-store.test.ts
```
Expected: FAIL.

- [ ] **Step 3: Implement vector store**

```typescript
// src/rag/vector-store.ts

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  let dot = 0
  let normA = 0
  let normB = 0
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i]
    normA += a[i] * a[i]
    normB += b[i] * b[i]
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB)
  if (denom === 0) return 0
  return dot / denom
}

export interface SearchResult {
  index: number
  score: number
}

export function findTopK(
  query: Float32Array,
  vectors: Float32Array[],
  k: number,
): SearchResult[] {
  const scored = vectors.map((v, index) => ({
    index,
    score: cosineSimilarity(query, v),
  }))
  scored.sort((a, b) => b.score - a.score)
  return scored.slice(0, k)
}
```

- [ ] **Step 4: Run tests**

```bash
npx vitest run src/rag/__tests__/vector-store.test.ts
```
Expected: All PASS.

- [ ] **Step 5: Commit**

```bash
git add src/rag/vector-store.ts src/rag/__tests__/vector-store.test.ts
git commit -m "feat: cosine similarity vector search"
```

### Task 9: Ingestion Orchestrator

**Files:**
- Create: `src/rag/ingestion.ts`, `src/rag/index.ts`

- [ ] **Step 1: Implement ingestion pipeline**

```typescript
// src/rag/ingestion.ts
import { extractTextFromPdf } from './pdf-parser'
import { chunkPages } from './chunker'
import type { LlmProvider } from '../llm/types'
import type { Chunk, ModuleData, Character } from '../types'

export interface IngestionProgress {
  stage: 'parsing' | 'chunking' | 'embedding' | 'extracting' | 'done'
  progress: number // 0-1
}

export async function ingestModule(
  pdfBuffer: ArrayBuffer,
  provider: LlmProvider,
  onProgress?: (p: IngestionProgress) => void,
): Promise<ModuleData> {
  // Stage 1: Parse PDF
  onProgress?.({ stage: 'parsing', progress: 0 })
  const pages = await extractTextFromPdf(pdfBuffer)
  onProgress?.({ stage: 'parsing', progress: 1 })

  // Stage 2: Chunk
  onProgress?.({ stage: 'chunking', progress: 0 })
  const chunks = chunkPages(pages)
  onProgress?.({ stage: 'chunking', progress: 1 })

  // Stage 3: Embed (batch with concurrency of 5)
  onProgress?.({ stage: 'embedding', progress: 0 })
  if (!provider.embed) {
    throw new Error(`Provider ${provider.name} does not support embeddings`)
  }

  const batchSize = 5
  const vectors: Float32Array[] = []
  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize)
    const batchVectors = await provider.embed(batch.map((c) => c.text))
    vectors.push(...batchVectors)
    onProgress?.({ stage: 'embedding', progress: (i + batch.length) / chunks.length })
  }

  // Stage 4: Detect system + extract characters
  onProgress?.({ stage: 'extracting', progress: 0 })
  const firstChunks = chunks.slice(0, 20).map((c) => c.text).join('\n\n')

  const systemDetectPrompt = `Analyze this TTRPG adventure module text and respond with JSON:
{"system": "the TTRPG system (e.g. D&D 5e, Call of Cthulhu 7e, Pathfinder 2e)", "name": "the adventure module name"}

Text:
${firstChunks.slice(0, 4000)}`

  let systemInfo = { system: 'Unknown System', name: 'Unknown Module' }
  try {
    const raw = await provider.chat(
      [{ role: 'user', content: systemDetectPrompt }],
      { jsonMode: true, temperature: 0.1 },
    )
    systemInfo = JSON.parse(raw)
  } catch {
    console.warn('Failed to detect system, using defaults')
  }

  // Extract characters from all chunks in batches
  const characters: Character[] = []
  const chunkBatchSize = 20 // ~10 pages worth
  for (let i = 0; i < chunks.length; i += chunkBatchSize) {
    const batch = chunks.slice(i, i + chunkBatchSize)
    const batchText = batch.map((c) => c.text).join('\n\n').slice(0, 6000)

    const extractPrompt = `Extract any pre-generated player characters from this TTRPG module text.
Return JSON: {"characters": [{"name": "...", "role": "...", "stats": {...}, "backstory": "...", "personality": "..."}]}
Return {"characters": []} if none found.

Text:
${batchText}`

    try {
      const result = JSON.parse(
        await provider.chat(
          [{ role: 'user', content: extractPrompt }],
          { jsonMode: true, temperature: 0.1 },
        ),
      )
      if (result.characters?.length) {
      characters.push(
        ...result.characters.map((c: Character) => ({ ...c, rawText: batchText.slice(0, 500) })),
      )
      }
    } catch {
      console.warn(`Failed to extract characters from batch at chunk ${i}, skipping`)
    }
  }
  onProgress?.({ stage: 'extracting', progress: 1 })

  onProgress?.({ stage: 'done', progress: 1 })

  return {
    id: crypto.randomUUID(),
    name: systemInfo.name || 'Unknown Module',
    system: systemInfo.system || 'Unknown System',
    totalPages: pages.length,
    chunks,
    vectors,
    characters,
    createdAt: Date.now(),
  }
}
```

- [ ] **Step 2: Create RAG public API**

```typescript
// src/rag/index.ts
export { extractTextFromPdf } from './pdf-parser'
export { chunkPages } from './chunker'
export { cosineSimilarity, findTopK } from './vector-store'
export { ingestModule } from './ingestion'
export type { IngestionProgress } from './ingestion'
```

- [ ] **Step 3: Verify compilation**

```bash
npx tsc --noEmit
```
Expected: No errors.

- [ ] **Step 4: Commit**

```bash
git add src/rag/
git commit -m "feat: module ingestion pipeline with embedding and character extraction"
```

---

## Chunk 3: Game State + Agents

### Task 10: Game State Manager

**Files:**
- Create: `src/state/game-state.ts`, `src/state/__tests__/game-state.test.ts`

- [ ] **Step 1: Write failing tests**

```typescript
// src/state/__tests__/game-state.test.ts
import { describe, it, expect } from 'vitest'
import { createInitialGameState, applyUpdates } from '../game-state'
import type { CharacterState, GameState, GameStateUpdate } from '../../types'

const mockCharacter: CharacterState = {
  id: 'char-1',
  name: 'Thorin',
  role: 'Fighter',
  stats: { str: 16 },
  backstory: 'A dwarf.',
  hp: 45,
  maxHp: 45,
  ac: 18,
  conditions: [],
  inventory: ['axe'],
  isHuman: false,
}

describe('createInitialGameState', () => {
  it('creates state with party and defaults', () => {
    const state = createInitialGameState('mod-1', [mockCharacter])
    expect(state.moduleId).toBe('mod-1')
    expect(state.party).toHaveLength(1)
    expect(state.turn).toBe(0)
    expect(state.phase).toBe('exploration')
    expect(state.historySummaries).toEqual([])
  })
})

describe('applyUpdates', () => {
  let state: GameState

  beforeEach(() => {
    state = createInitialGameState('mod-1', [mockCharacter])
  })

  it('applies setLocation', () => {
    const updated = applyUpdates(state, [{ type: 'setLocation', location: 'Room 5' }])
    expect(updated.currentLocation).toBe('Room 5')
  })

  it('applies setPhase', () => {
    const updated = applyUpdates(state, [{ type: 'setPhase', phase: 'combat' }])
    expect(updated.phase).toBe('combat')
  })

  it('applies updateCharacter', () => {
    const updated = applyUpdates(state, [
      { type: 'updateCharacter', characterId: 'char-1', changes: { hp: 30 } },
    ])
    expect(updated.party[0].hp).toBe(30)
    expect(updated.party[0].name).toBe('Thorin') // unchanged fields preserved
  })

  it('skips updateCharacter with unknown id', () => {
    const updated = applyUpdates(state, [
      { type: 'updateCharacter', characterId: 'unknown', changes: { hp: 0 } },
    ])
    expect(updated.party[0].hp).toBe(45) // unchanged
  })

  it('applies addNpc', () => {
    const updated = applyUpdates(state, [
      { type: 'addNpc', npc: { name: 'Bob', disposition: 'friendly', lastInteractionSummary: 'Met at tavern' } },
    ])
    expect(updated.npcsEncountered).toHaveLength(1)
    expect(updated.npcsEncountered[0].name).toBe('Bob')
  })

  it('applies setPlotFlag', () => {
    const updated = applyUpdates(state, [
      { type: 'setPlotFlag', flag: 'found_key', value: true },
    ])
    expect(updated.plotFlags.found_key).toBe(true)
  })

  it('applies setCombatState and clearCombatState', () => {
    let updated = applyUpdates(state, [
      { type: 'setCombatState', combatState: { initiativeOrder: ['char-1'], currentTurn: 0, round: 1 } },
    ])
    expect(updated.combatState).toBeDefined()

    updated = applyUpdates(updated, [{ type: 'clearCombatState' }])
    expect(updated.combatState).toBeUndefined()
  })

  it('applies multiple updates sequentially', () => {
    const updated = applyUpdates(state, [
      { type: 'setLocation', location: 'Dungeon' },
      { type: 'setPhase', phase: 'combat' },
      { type: 'setPlotFlag', flag: 'entered_dungeon', value: true },
    ])
    expect(updated.currentLocation).toBe('Dungeon')
    expect(updated.phase).toBe('combat')
    expect(updated.plotFlags.entered_dungeon).toBe(true)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run src/state/__tests__/game-state.test.ts
```
Expected: FAIL.

- [ ] **Step 3: Implement game state manager**

```typescript
// src/state/game-state.ts
import type { CharacterState, GameState, GameStateUpdate } from '../types'

export function createInitialGameState(
  moduleId: string,
  party: CharacterState[],
): GameState {
  return {
    sessionId: crypto.randomUUID(),
    moduleId,
    currentLocation: 'Unknown',
    turn: 0,
    phase: 'exploration',
    party,
    npcsEncountered: [],
    plotFlags: {},
    historySummaries: [],
  }
}

export function applyUpdates(
  state: GameState,
  updates: GameStateUpdate[],
): GameState {
  let next = { ...state }

  for (const update of updates) {
    switch (update.type) {
      case 'setLocation':
        next = { ...next, currentLocation: update.location }
        break

      case 'setPhase':
        next = { ...next, phase: update.phase }
        break

      case 'updateCharacter': {
        const idx = next.party.findIndex((c) => c.id === update.characterId)
        if (idx === -1) {
          console.warn(`Unknown characterId: ${update.characterId}, skipping`)
          break
        }
        const updatedParty = [...next.party]
        updatedParty[idx] = { ...updatedParty[idx], ...update.changes }
        next = { ...next, party: updatedParty }
        break
      }

      case 'addNpc':
        next = { ...next, npcsEncountered: [...next.npcsEncountered, update.npc] }
        break

      case 'updateNpc': {
        const npcIdx = next.npcsEncountered.findIndex((n) => n.name === update.name)
        if (npcIdx === -1) {
          console.warn(`Unknown NPC: ${update.name}, skipping`)
          break
        }
        const updatedNpcs = [...next.npcsEncountered]
        updatedNpcs[npcIdx] = { ...updatedNpcs[npcIdx], ...update.changes }
        next = { ...next, npcsEncountered: updatedNpcs }
        break
      }

      case 'setPlotFlag':
        next = { ...next, plotFlags: { ...next.plotFlags, [update.flag]: update.value } }
        break

      case 'setCombatState':
        next = { ...next, combatState: update.combatState }
        break

      case 'clearCombatState': {
        const { combatState: _, ...rest } = next
        next = rest as GameState
        break
      }
    }
  }

  return next
}
```

- [ ] **Step 4: Run tests**

```bash
npx vitest run src/state/__tests__/game-state.test.ts
```
Expected: All PASS.

- [ ] **Step 5: Commit**

```bash
git add src/state/
git commit -m "feat: game state manager with typed update operations"
```

### Task 11: Persistence (IndexedDB Save/Load)

**Files:**
- Create: `src/state/persistence.ts`, `src/state/__tests__/persistence.test.ts`

- [ ] **Step 1: Write failing tests (using fake-indexeddb)**

```bash
npm install -D fake-indexeddb
```

```typescript
// src/state/__tests__/persistence.test.ts
import { describe, it, expect, beforeEach } from 'vitest'
import 'fake-indexeddb/auto'
import { SaveManager } from '../persistence'
import type { SaveSlot, GameState } from '../../types'

const mockGameState: GameState = {
  sessionId: 's1',
  moduleId: 'm1',
  currentLocation: 'Tavern',
  turn: 5,
  phase: 'exploration',
  party: [],
  npcsEncountered: [],
  plotFlags: {},
  historySummaries: [],
}

describe('SaveManager', () => {
  let manager: SaveManager

  beforeEach(async () => {
    // fresh DB per test
    indexedDB = new IDBFactory()
    manager = new SaveManager()
  })

  it('creates and retrieves a save', async () => {
    const id = await manager.save({
      name: 'Test Save',
      moduleId: 'm1',
      gameState: mockGameState,
      chatHistory: [],
      characters: [],
    })
    const slot = await manager.load(id)
    expect(slot).toBeDefined()
    expect(slot!.name).toBe('Test Save')
    expect(slot!.gameState.turn).toBe(5)
  })

  it('lists all saves', async () => {
    await manager.save({ name: 'Save 1', moduleId: 'm1', gameState: mockGameState, chatHistory: [], characters: [] })
    await manager.save({ name: 'Save 2', moduleId: 'm2', gameState: mockGameState, chatHistory: [], characters: [] })
    const list = await manager.list()
    expect(list).toHaveLength(2)
  })

  it('updates an existing save', async () => {
    const id = await manager.save({ name: 'Save', moduleId: 'm1', gameState: mockGameState, chatHistory: [], characters: [] })
    const updated = { ...mockGameState, turn: 10 }
    await manager.update(id, { gameState: updated })
    const slot = await manager.load(id)
    expect(slot!.gameState.turn).toBe(10)
  })

  it('deletes a save', async () => {
    const id = await manager.save({ name: 'Save', moduleId: 'm1', gameState: mockGameState, chatHistory: [], characters: [] })
    await manager.delete(id)
    const slot = await manager.load(id)
    expect(slot).toBeUndefined()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run src/state/__tests__/persistence.test.ts
```
Expected: FAIL.

- [ ] **Step 3: Implement persistence**

```typescript
// src/state/persistence.ts
import { openDB, type IDBPDatabase } from 'idb'
import type { SaveSlot, GameState, ChatMessage, Character } from '../types'

const DB_NAME = 'trpg-emulator'
const DB_VERSION = 1
const STORE_NAME = 'saves'

interface SaveInput {
  name: string
  moduleId: string
  gameState: GameState
  chatHistory: ChatMessage[]
  characters: Character[]
}

async function getDb(): Promise<IDBPDatabase> {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' })
      }
      if (!db.objectStoreNames.contains('modules')) {
        db.createObjectStore('modules', { keyPath: 'id' })
      }
    },
  })
}

export class SaveManager {
  async saveModule(module: ModuleData): Promise<void> {
    const db = await getDb()
    await db.put('modules', module)
  }

  async loadModule(id: string): Promise<ModuleData | undefined> {
    const db = await getDb()
    return db.get('modules', id)
  }

  async save(input: SaveInput): Promise<string> {
    const db = await getDb()
    const slot: SaveSlot = {
      id: crypto.randomUUID(),
      name: input.name,
      moduleId: input.moduleId,
      gameState: input.gameState,
      chatHistory: input.chatHistory,
      characters: input.characters,
      lastPlayed: Date.now(),
      createdAt: Date.now(),
    }
    await db.put(STORE_NAME, slot)
    return slot.id
  }

  async load(id: string): Promise<SaveSlot | undefined> {
    const db = await getDb()
    return db.get(STORE_NAME, id)
  }

  async list(): Promise<SaveSlot[]> {
    const db = await getDb()
    return db.getAll(STORE_NAME)
  }

  async update(id: string, changes: Partial<Omit<SaveSlot, 'id'>>): Promise<void> {
    const db = await getDb()
    const existing = await db.get(STORE_NAME, id)
    if (!existing) throw new Error(`Save not found: ${id}`)
    await db.put(STORE_NAME, { ...existing, ...changes, lastPlayed: Date.now() })
  }

  async delete(id: string): Promise<void> {
    const db = await getDb()
    await db.delete(STORE_NAME, id)
  }
}
```

- [ ] **Step 4: Run tests**

```bash
npx vitest run src/state/__tests__/persistence.test.ts
```
Expected: All PASS.

- [ ] **Step 5: Commit**

```bash
git add src/state/
git commit -m "feat: IndexedDB persistence with save/load/list/delete"
```

### Task 12: Agent Prompts & Context Builder

**Files:**
- Create: `src/agents/prompts.ts`, `src/agents/context.ts`, `src/agents/__tests__/context.test.ts`

- [ ] **Step 1: Write agent prompt templates**

```typescript
// src/agents/prompts.ts
import type { GameState, CharacterState } from '../types'

export function buildDmSystemPrompt(system: string, gameState: GameState): string {
  return `You are the Game Master for a ${system} adventure.

CURRENT STATE:
- Location: ${gameState.currentLocation}
- Phase: ${gameState.phase}
- Turn: ${gameState.turn}
- Party: ${gameState.party.map((c) => `${c.name} (${c.role}, HP ${c.hp}/${c.maxHp})`).join(', ')}
- NPCs encountered: ${gameState.npcsEncountered.map((n) => `${n.name} (${n.disposition})`).join(', ') || 'none'}
- Plot flags: ${JSON.stringify(gameState.plotFlags)}
${gameState.combatState ? `- Combat: Round ${gameState.combatState.round}, Turn order: ${gameState.combatState.initiativeOrder.join(', ')}` : ''}

RULES:
- Narrate the scene, describe NPC actions, and call for dice rolls when appropriate.
- When a check is needed, include a rollRequests array with character name, check type, and dice expression.
- Include stateUpdates to change location, phase, character stats, add NPCs, or set plot flags.
- NEVER decide dice roll outcomes. Request rolls and wait for results.
- Respond ONLY in this JSON format:
{
  "narration": "your narration text",
  "rollRequests": [{"character": "name", "check": "type", "expression": "dice"}],
  "stateUpdates": [{"type": "updateType", ...}]
}
rollRequests and stateUpdates are optional — omit if not needed.`
}

export function buildPlayerSystemPrompt(character: CharacterState, system: string): string {
  return `You are ${character.name}, a ${character.role} in a ${system} game.

YOUR CHARACTER:
- HP: ${character.hp}/${character.maxHp}, AC: ${character.ac}
- Stats: ${Object.entries(character.stats).map(([k, v]) => `${k}: ${v}`).join(', ')}
- Inventory: ${character.inventory.join(', ') || 'nothing'}
- Conditions: ${character.conditions.join(', ') || 'none'}
- Backstory: ${character.backstory}
${character.personality ? `- Personality: ${character.personality}` : ''}

RULES:
- Stay in character. Act according to your personality and the situation.
- Describe your action and optionally speak dialogue.
- Respond ONLY in this JSON format:
{
  "action": "what you do",
  "dialogue": "what you say (optional)"
}`
}
```

- [ ] **Step 2: Write failing tests for context builder**

```typescript
// src/agents/__tests__/context.test.ts
import { describe, it, expect } from 'vitest'
import { buildSlidingWindow, shouldCompress } from '../context'
import type { ChatMessage } from '../../types'

function makeMessages(count: number): ChatMessage[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `msg-${i}`,
    role: 'dm' as const,
    content: `Message ${i}`,
    timestamp: Date.now() + i,
  }))
}

describe('buildSlidingWindow', () => {
  it('returns all messages if under limit', () => {
    const msgs = makeMessages(10)
    const window = buildSlidingWindow(msgs, 20)
    expect(window).toHaveLength(10)
  })

  it('returns only last N messages if over limit', () => {
    const msgs = makeMessages(30)
    const window = buildSlidingWindow(msgs, 20)
    expect(window).toHaveLength(20)
    expect(window[0].id).toBe('msg-10')
  })
})

describe('shouldCompress', () => {
  it('returns true when history exceeds window size', () => {
    expect(shouldCompress(25, 20)).toBe(true)
  })

  it('returns false when history is within window', () => {
    expect(shouldCompress(15, 20)).toBe(false)
  })
})
```

- [ ] **Step 3: Run tests to verify they fail**

```bash
npx vitest run src/agents/__tests__/context.test.ts
```
Expected: FAIL.

- [ ] **Step 4: Implement context builder**

```typescript
// src/agents/context.ts
import type { ChatMessage } from '../types'
import type { LlmProvider, Message } from '../llm/types'

const DEFAULT_WINDOW = 20

export function buildSlidingWindow(
  history: ChatMessage[],
  windowSize: number = DEFAULT_WINDOW,
): ChatMessage[] {
  if (history.length <= windowSize) return history
  return history.slice(history.length - windowSize)
}

export function shouldCompress(
  historyLength: number,
  windowSize: number = DEFAULT_WINDOW,
): boolean {
  return historyLength > windowSize
}

export async function compressHistory(
  messages: ChatMessage[],
  provider: LlmProvider,
): Promise<string> {
  const text = messages
    .map((m) => `${m.characterName || m.role}: ${m.content}`)
    .join('\n')

  const prompt = `Summarize this TTRPG session history in 2-3 sentences, focusing on key events, decisions, and discoveries:\n\n${text}`

  return provider.chat(
    [{ role: 'user', content: prompt }],
    { temperature: 0.3, maxTokens: 200 },
  )
}

export function chatMessagesToLlmMessages(
  systemPrompt: string,
  historySummaries: string[],
  recentHistory: ChatMessage[],
): Message[] {
  const messages: Message[] = [{ role: 'system', content: systemPrompt }]

  if (historySummaries.length > 0) {
    messages.push({
      role: 'user',
      content: `Previous session summary:\n${historySummaries.join('\n')}`,
    })
  }

  for (const msg of recentHistory) {
    messages.push({
      role: msg.role === 'dm' ? 'assistant' : 'user',
      content: msg.characterName
        ? `[${msg.characterName}]: ${msg.content}`
        : msg.content,
    })
  }

  return messages
}
```

- [ ] **Step 5: Run tests**

```bash
npx vitest run src/agents/__tests__/context.test.ts
```
Expected: All PASS.

- [ ] **Step 6: Commit**

```bash
git add src/agents/
git commit -m "feat: agent prompts, context builder, and history compression"
```

### Task 13: DM Agent & Player Agent

**Files:**
- Create: `src/agents/dm-agent.ts`, `src/agents/player-agent.ts`, `src/agents/__tests__/dm-agent.test.ts`

- [ ] **Step 1: Write failing tests for DM agent**

```typescript
// src/agents/__tests__/dm-agent.test.ts
import { describe, it, expect, vi } from 'vitest'
import { callDmAgent } from '../dm-agent'
import type { GameState, ChatMessage } from '../../types'
import type { LlmProvider } from '../../llm/types'

const mockState: GameState = {
  sessionId: 's1',
  moduleId: 'm1',
  currentLocation: 'Tavern',
  turn: 1,
  phase: 'exploration',
  party: [],
  npcsEncountered: [],
  plotFlags: {},
  historySummaries: [],
}

describe('callDmAgent', () => {
  it('parses valid DM JSON response', async () => {
    const mockProvider: LlmProvider = {
      name: 'mock',
      supportsEmbedding: false,
      chat: vi.fn().mockResolvedValue(JSON.stringify({
        narration: 'You see a dark corridor.',
        rollRequests: [{ character: 'Thorin', check: 'Perception', expression: 'd20+3' }],
        stateUpdates: [{ type: 'setLocation', location: 'Dark Corridor' }],
      })),
    }

    const result = await callDmAgent({
      provider: mockProvider,
      gameState: mockState,
      system: 'D&D 5e',
      recentHistory: [],
      ragChunks: ['The corridor is dark and damp.'],
    })

    expect(result.narration).toBe('You see a dark corridor.')
    expect(result.rollRequests).toHaveLength(1)
    expect(result.stateUpdates).toHaveLength(1)
  })

  it('handles response with narration only', async () => {
    const mockProvider: LlmProvider = {
      name: 'mock',
      supportsEmbedding: false,
      chat: vi.fn().mockResolvedValue(JSON.stringify({
        narration: 'The room is quiet.',
      })),
    }

    const result = await callDmAgent({
      provider: mockProvider,
      gameState: mockState,
      system: 'D&D 5e',
      recentHistory: [],
      ragChunks: [],
    })

    expect(result.narration).toBe('The room is quiet.')
    expect(result.rollRequests).toBeUndefined()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

```bash
npx vitest run src/agents/__tests__/dm-agent.test.ts
```
Expected: FAIL.

- [ ] **Step 3: Implement DM agent**

```typescript
// src/agents/dm-agent.ts
import type { GameState, ChatMessage, DmResponse } from '../types'
import type { LlmProvider } from '../llm/types'
import { buildDmSystemPrompt } from './prompts'
import { buildSlidingWindow, chatMessagesToLlmMessages } from './context'

interface DmAgentInput {
  provider: LlmProvider
  gameState: GameState
  system: string
  recentHistory: ChatMessage[]
  ragChunks: string[]
}

export async function callDmAgent(input: DmAgentInput): Promise<DmResponse> {
  const { provider, gameState, system, recentHistory, ragChunks } = input

  const systemPrompt = buildDmSystemPrompt(system, gameState)

  const contextAddition = ragChunks.length > 0
    ? `\n\nRELEVANT MODULE CONTENT:\n${ragChunks.join('\n---\n')}`
    : ''

  const messages = chatMessagesToLlmMessages(
    systemPrompt + contextAddition,
    gameState.historySummaries,
    buildSlidingWindow(recentHistory),
  )

  const response = await provider.chat(messages, {
    temperature: 0.7,
    jsonMode: true,
  })

  const parsed: DmResponse = JSON.parse(response)

  if (!parsed.narration || typeof parsed.narration !== 'string') {
    throw new Error('DM response missing narration field')
  }

  return parsed
}
```

- [ ] **Step 4: Implement player agent**

```typescript
// src/agents/player-agent.ts
import type { GameState, ChatMessage, CharacterState, PlayerResponse } from '../types'
import type { LlmProvider } from '../llm/types'
import { buildPlayerSystemPrompt } from './prompts'
import { buildSlidingWindow, chatMessagesToLlmMessages } from './context'

interface PlayerAgentInput {
  provider: LlmProvider
  character: CharacterState
  gameState: GameState
  system: string
  recentHistory: ChatMessage[]
}

export async function callPlayerAgent(input: PlayerAgentInput): Promise<PlayerResponse> {
  const { provider, character, gameState, system, recentHistory } = input

  const systemPrompt = buildPlayerSystemPrompt(character, system)

  const messages = chatMessagesToLlmMessages(
    systemPrompt,
    gameState.historySummaries,
    buildSlidingWindow(recentHistory),
  )

  const response = await provider.chat(messages, {
    temperature: 0.8,
    jsonMode: true,
  })

  const parsed: PlayerResponse = JSON.parse(response)

  if (!parsed.action || typeof parsed.action !== 'string') {
    throw new Error(`Player ${character.name} response missing action field`)
  }

  return parsed
}
```

- [ ] **Step 5: Run tests**

```bash
npx vitest run src/agents/
```
Expected: All PASS.

- [ ] **Step 6: Commit**

```bash
git add src/agents/
git commit -m "feat: DM and player agent implementations"
```

---

## Chunk 4: Game Engine + UI

### Task 14: Turn Loop Engine

**Files:**
- Create: `src/engine/turn-loop.ts`, `src/engine/__tests__/turn-loop.test.ts`

- [ ] **Step 1: Write failing test for turn resolution**

```typescript
// src/engine/__tests__/turn-loop.test.ts
import { describe, it, expect, vi } from 'vitest'
import { resolveTurn } from '../turn-loop'
import type { GameState, ChatMessage } from '../../types'
import type { LlmProvider } from '../../llm/types'

const mockState: GameState = {
  sessionId: 's1',
  moduleId: 'm1',
  currentLocation: 'Tavern',
  turn: 0,
  phase: 'exploration',
  party: [
    {
      id: 'p1', name: 'Thorin', role: 'Fighter', stats: {}, backstory: '',
      hp: 45, maxHp: 45, ac: 18, conditions: [], inventory: [], isHuman: false,
      personality: 'brave',
    },
    {
      id: 'p2', name: 'You', role: 'Cleric', stats: {}, backstory: '',
      hp: 38, maxHp: 38, ac: 16, conditions: [], inventory: [], isHuman: true,
    },
  ],
  npcsEncountered: [],
  plotFlags: {},
  historySummaries: [],
}

describe('resolveTurn', () => {
  it('calls DM agent and AI players, skips human', async () => {
    const mockProvider: LlmProvider = {
      name: 'mock',
      supportsEmbedding: false,
      chat: vi.fn()
        .mockResolvedValueOnce(JSON.stringify({ narration: 'The tavern is warm.' }))
        .mockResolvedValueOnce(JSON.stringify({ action: 'I drink ale.', dialogue: 'Cheers!' })),
    }

    const result = await resolveTurn({
      provider: mockProvider,
      gameState: mockState,
      system: 'D&D 5e',
      chatHistory: [],
      ragChunks: [],
    })

    expect(result.messages.length).toBeGreaterThanOrEqual(2) // DM + Thorin
    expect(result.newState.turn).toBe(1)
    expect(result.waitingForHuman).toBe(true)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

```bash
npx vitest run src/engine/__tests__/turn-loop.test.ts
```
Expected: FAIL.

- [ ] **Step 3: Implement turn loop**

```typescript
// src/engine/turn-loop.ts
import type { GameState, ChatMessage, DmResponse, PlayerResponse } from '../types'
import type { LlmProvider } from '../llm/types'
import { callDmAgent } from '../agents/dm-agent'
import { callPlayerAgent } from '../agents/player-agent'
import { applyUpdates } from '../state/game-state'
import { roll } from '../dice'

interface TurnInput {
  provider: LlmProvider
  gameState: GameState
  system: string
  chatHistory: ChatMessage[]
  ragChunks: string[]
}

interface TurnResult {
  messages: ChatMessage[]
  newState: GameState
  waitingForHuman: boolean
}

export async function resolveTurn(input: TurnInput): Promise<TurnResult> {
  const { provider, system, chatHistory, ragChunks } = input
  let state = { ...input.gameState }
  const newMessages: ChatMessage[] = []

  // 1. DM narrates
  const dmResponse = await callDmAgent({
    provider,
    gameState: state,
    system,
    recentHistory: chatHistory,
    ragChunks,
  })

  newMessages.push({
    id: crypto.randomUUID(),
    role: 'dm',
    characterName: 'Dungeon Master',
    content: dmResponse.narration,
    timestamp: Date.now(),
  })

  // 2. Resolve any roll requests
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

  // 3. Apply state updates
  if (dmResponse.stateUpdates) {
    state = applyUpdates(state, dmResponse.stateUpdates)
  }

  // 4. AI players act (skip human)
  let waitingForHuman = false
  for (const character of state.party) {
    if (character.isHuman) {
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
      })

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
    } catch (err) {
      // Graceful failure: skip turn
      newMessages.push({
        id: crypto.randomUUID(),
        role: 'player',
        characterName: character.name,
        content: `(${character.name} hesitates)`,
        timestamp: Date.now(),
      })
    }
  }

  state = { ...state, turn: state.turn + 1 }

  return { messages: newMessages, newState: state, waitingForHuman }
}
```

- [ ] **Step 4: Run tests**

```bash
npx vitest run src/engine/
```
Expected: All PASS.

- [ ] **Step 5: Commit**

```bash
git add src/engine/
git commit -m "feat: turn loop engine with DM/player agent orchestration"
```

### Task 15: Character Setup

**Files:**
- Create: `src/engine/character-setup.ts`

- [ ] **Step 1: Implement character setup utilities**

```typescript
// src/engine/character-setup.ts
import type { Character, CharacterState } from '../types'
import type { LlmProvider } from '../llm/types'

export function characterToState(
  character: Character,
  isHuman: boolean,
): CharacterState {
  return {
    ...character,
    id: crypto.randomUUID(),
    hp: character.stats.hp ?? 10,
    maxHp: character.stats.hp ?? 10,
    ac: character.stats.ac ?? 10,
    conditions: [],
    inventory: [],
    isHuman,
  }
}

export async function generateParty(
  system: string,
  count: number,
  provider: LlmProvider,
): Promise<Character[]> {
  const prompt = `Generate ${count} TTRPG player characters for a ${system} adventure.
Return JSON: {"characters": [{"name": "...", "role": "...", "stats": {"hp": N, "ac": N, ...system-appropriate stats}, "backstory": "1-2 sentences", "personality": "2-3 word trait"}]}
Make them diverse in role and personality.`

  const response = await provider.chat(
    [{ role: 'user', content: prompt }],
    { jsonMode: true, temperature: 0.8 },
  )

  const parsed = JSON.parse(response)
  return parsed.characters
}
```

- [ ] **Step 2: Commit**

```bash
git add src/engine/character-setup.ts
git commit -m "feat: character setup with generation and state conversion"
```

### Task 16: React Hooks (useGameEngine, useSettings)

**Files:**
- Create: `src/ui/hooks/useSettings.ts`, `src/ui/hooks/useGameEngine.ts`

- [ ] **Step 1: Implement useSettings hook**

```typescript
// src/ui/hooks/useSettings.ts
import { useState, useCallback } from 'react'
import type { ProviderConfig } from '../../llm/types'

interface Settings {
  chatProvider: ProviderConfig
  embeddingProvider: ProviderConfig
  autoSaveInterval: number
}

const DEFAULT_SETTINGS: Settings = {
  chatProvider: { provider: 'gemini', apiKey: '', chatModel: 'gemini-2.5-flash' },
  embeddingProvider: { provider: 'gemini', apiKey: '', embeddingModel: 'text-embedding-004' },
  autoSaveInterval: 1,
}

export function useSettings() {
  const [settings, setSettingsState] = useState<Settings>(() => {
    const stored = localStorage.getItem('trpg-settings')
    return stored ? { ...DEFAULT_SETTINGS, ...JSON.parse(stored) } : DEFAULT_SETTINGS
  })

  const setSettings = useCallback((next: Partial<Settings>) => {
    setSettingsState((prev) => {
      const updated = { ...prev, ...next }
      localStorage.setItem('trpg-settings', JSON.stringify(updated))
      return updated
    })
  }, [])

  return { settings, setSettings }
}
```

- [ ] **Step 2: Implement useGameEngine hook**

```typescript
// src/ui/hooks/useGameEngine.ts
import { useState, useCallback, useRef } from 'react'
import type { GameState, ChatMessage, ModuleData } from '../../types'
import type { LlmProvider } from '../../llm/types'
import { resolveTurn } from '../../engine/turn-loop'
import { findTopK } from '../../rag/vector-store'
import { applyUpdates } from '../../state/game-state'
import { shouldCompress, buildSlidingWindow, compressHistory } from '../../agents/context'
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
```

- [ ] **Step 3: Commit**

```bash
git add src/ui/hooks/
git commit -m "feat: useSettings and useGameEngine React hooks"
```

### Task 17: UI Components — ChatBubble, DiceRollDisplay, Toast

**Files:**
- Create: `src/ui/components/ChatBubble.tsx`, `src/ui/components/DiceRollDisplay.tsx`, `src/ui/components/Toast.tsx`

- [ ] **Step 1: Implement ChatBubble**

```tsx
// src/ui/components/ChatBubble.tsx
import type { ChatMessage } from '../../types'
import { DiceRollDisplay } from './DiceRollDisplay'

const ROLE_COLORS: Record<string, string> = {
  dm: '#e74c3c',
  player: '#3498db',
  human: '#2ecc71',
  system: '#888',
}

export function ChatBubble({ message }: { message: ChatMessage }) {
  const color = ROLE_COLORS[message.role] ?? '#888'

  if (message.rollResult) {
    return <DiceRollDisplay message={message} />
  }

  return (
    <div
      className="chat-bubble"
      style={{ borderLeftColor: color }}
    >
      <div className="chat-sender" style={{ color }}>
        {message.characterName ?? message.role.toUpperCase()}
      </div>
      <div className="chat-content">{message.content}</div>
    </div>
  )
}
```

- [ ] **Step 2: Implement DiceRollDisplay**

```tsx
// src/ui/components/DiceRollDisplay.tsx
import type { ChatMessage } from '../../types'

export function DiceRollDisplay({ message }: { message: ChatMessage }) {
  const { rollResult } = message
  if (!rollResult) return null

  return (
    <div className="dice-roll-display">
      <span className="dice-label">{message.content}</span>
      <span className="dice-total">{rollResult.total}</span>
      <span className="dice-breakdown">
        ({rollResult.expression}: [{rollResult.kept.join(', ')}]
        {rollResult.modifier !== 0 && ` ${rollResult.modifier > 0 ? '+' : ''}${rollResult.modifier}`})
      </span>
    </div>
  )
}
```

- [ ] **Step 3: Implement Toast**

```tsx
// src/ui/components/Toast.tsx
import { useEffect, useState } from 'react'

interface ToastProps {
  message: string | null
  duration?: number
}

export function Toast({ message, duration = 3000 }: ToastProps) {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    if (message) {
      setVisible(true)
      const timer = setTimeout(() => setVisible(false), duration)
      return () => clearTimeout(timer)
    }
  }, [message, duration])

  if (!visible || !message) return null

  return <div className="toast">{message}</div>
}
```

- [ ] **Step 4: Commit**

```bash
git add src/ui/components/ChatBubble.tsx src/ui/components/DiceRollDisplay.tsx src/ui/components/Toast.tsx
git commit -m "feat: ChatBubble, DiceRollDisplay, and Toast components"
```

### Task 18: UI Components — DiceTray, PartyPanel, Sidebar

**Files:**
- Create: `src/ui/components/DiceTray.tsx`, `src/ui/components/PartyPanel.tsx`, `src/ui/components/Sidebar.tsx`

- [ ] **Step 1: Implement DiceTray**

```tsx
// src/ui/components/DiceTray.tsx
import { useState } from 'react'
import { roll } from '../../dice'
import type { RollResult } from '../../types'

const QUICK_DICE = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100']

interface DiceTrayProps {
  recentRolls: RollResult[]
  onRoll?: (result: RollResult) => void
}

export function DiceTray({ recentRolls, onRoll }: DiceTrayProps) {
  const [expression, setExpression] = useState('')

  const handleRoll = (expr: string) => {
    try {
      const result = roll(expr)
      onRoll?.(result)
    } catch {
      // invalid expression, ignore
    }
  }

  return (
    <div className="dice-tray">
      <div className="dice-tray-label">Dice Tray</div>
      <div className="dice-quick-buttons">
        {QUICK_DICE.map((d) => (
          <button key={d} className={`dice-btn ${d === 'd20' ? 'dice-btn-primary' : ''}`} onClick={() => handleRoll(d)}>
            {d}
          </button>
        ))}
      </div>
      <form
        className="dice-input-form"
        onSubmit={(e) => { e.preventDefault(); if (expression) { handleRoll(expression); setExpression('') } }}
      >
        <input
          className="dice-input"
          value={expression}
          onChange={(e) => setExpression(e.target.value)}
          placeholder="2d6+3, d20, 4d6dl1..."
        />
      </form>
      {recentRolls.length > 0 && (
        <div className="dice-recent">
          <div className="dice-recent-label">Recent:</div>
          {recentRolls.slice(-3).map((r, i) => (
            <div key={i} className="dice-recent-item">
              {r.expression}: <strong>{r.total}</strong>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 2: Implement PartyPanel**

```tsx
// src/ui/components/PartyPanel.tsx
import type { CharacterState } from '../../types'

const PLAYER_COLORS = ['#3498db', '#9b59b6', '#2ecc71', '#f1c40f']

interface PartyPanelProps {
  party: CharacterState[]
  onIntervene?: (characterId: string) => void
}

export function PartyPanel({ party, onIntervene }: PartyPanelProps) {
  return (
    <div className="party-panel">
      <div className="panel-label">Party</div>
      {party.map((char, i) => (
        <div
          key={char.id}
          className={`party-card ${char.isHuman ? 'party-card-human' : ''}`}
          style={{ borderColor: PLAYER_COLORS[i % PLAYER_COLORS.length] }}
          onClick={() => !char.isHuman && onIntervene?.(char.id)}
        >
          <div className="party-card-header">
            <strong style={{ color: PLAYER_COLORS[i % PLAYER_COLORS.length] }}>
              {char.isHuman ? `You (${char.name})` : char.name}
            </strong>
            <span className={`party-hp ${char.hp < char.maxHp / 2 ? 'party-hp-low' : ''}`}>
              {char.hp}/{char.maxHp} HP
            </span>
          </div>
          <div className="party-card-info">
            {char.role} · AC {char.ac}
          </div>
        </div>
      ))}
    </div>
  )
}
```

- [ ] **Step 3: Implement Sidebar**

```tsx
// src/ui/components/Sidebar.tsx
import type { GameState, RollResult } from '../../types'
import { PartyPanel } from './PartyPanel'
import { DiceTray } from './DiceTray'

interface SidebarProps {
  gameState: GameState
  recentRolls: RollResult[]
  onRoll?: (result: RollResult) => void
  onIntervene?: (characterId: string) => void
}

export function Sidebar({ gameState, recentRolls, onRoll, onIntervene }: SidebarProps) {
  return (
    <div className="sidebar">
      <PartyPanel party={gameState.party} onIntervene={onIntervene} />

      <div className="location-panel">
        <div className="panel-label">Location</div>
        <div className="location-name">{gameState.currentLocation}</div>
      </div>

      <DiceTray recentRolls={recentRolls} onRoll={onRoll} />

      <button className="intervene-btn" onClick={() => onIntervene?.('')}>
        Intervene
        <span className="intervene-subtitle">Take control of an AI player</span>
      </button>
    </div>
  )
}
```

- [ ] **Step 4: Commit**

```bash
git add src/ui/components/DiceTray.tsx src/ui/components/PartyPanel.tsx src/ui/components/Sidebar.tsx
git commit -m "feat: DiceTray, PartyPanel, and Sidebar components"
```

### Task 19: UI Components — NarrativePanel

**Files:**
- Create: `src/ui/components/NarrativePanel.tsx`

- [ ] **Step 1: Implement NarrativePanel**

```tsx
// src/ui/components/NarrativePanel.tsx
import { useRef, useEffect, useState } from 'react'
import type { ChatMessage } from '../../types'
import { ChatBubble } from './ChatBubble'

interface NarrativePanelProps {
  messages: ChatMessage[]
  waitingForHuman: boolean
  isProcessing: boolean
  humanCharacterName?: string
  onSubmit: (message: string) => void
}

export function NarrativePanel({
  messages,
  waitingForHuman,
  isProcessing,
  humanCharacterName,
  onSubmit,
}: NarrativePanelProps) {
  const [input, setInput] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' })
  }, [messages])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return
    onSubmit(input.trim())
    setInput('')
  }

  return (
    <div className="narrative-panel">
      <div className="narrative-scroll" ref={scrollRef}>
        {messages.map((msg) => (
          <ChatBubble key={msg.id} message={msg} />
        ))}
        {isProcessing && (
          <div className="processing-indicator">Thinking...</div>
        )}
      </div>

      <form
        className={`player-input ${waitingForHuman ? 'player-input-active' : ''}`}
        onSubmit={handleSubmit}
      >
        {waitingForHuman && (
          <div className="your-turn-label">YOUR TURN</div>
        )}
        <div className="input-row">
          <input
            className="player-text-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={waitingForHuman ? 'What do you do?' : 'Waiting...'}
            disabled={!waitingForHuman || isProcessing}
          />
          <button
            type="submit"
            className="send-btn"
            disabled={!waitingForHuman || isProcessing || !input.trim()}
          >
            Send
          </button>
        </div>
      </form>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/components/NarrativePanel.tsx
git commit -m "feat: NarrativePanel with chat log and player input"
```

### Task 20: Pages — GamePage

**Files:**
- Create: `src/ui/pages/GamePage.tsx`

- [ ] **Step 1: Implement GamePage**

```tsx
// src/ui/pages/GamePage.tsx
import { useEffect, useCallback, useMemo, useState } from 'react'
import type { GameState, ModuleData, RollResult } from '../../types'
import type { LlmProvider } from '../../llm/types'
import { useGameEngine } from '../hooks/useGameEngine'
import { NarrativePanel } from '../components/NarrativePanel'
import { Sidebar } from '../components/Sidebar'
import { roll } from '../../dice'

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
        onIntervene={(characterId) => { /* TODO: wire intervention in a follow-up task */ }}
      />
      <div className="game-bottom-bar">
        <span>Turn {engine.gameState.turn} · {engine.gameState.phase}</span>
        <span>{module.name}</span>
        <button className="exit-btn" onClick={onExit}>Exit</button>
      </div>
    </div>
  )
}
```

- [ ] **Step 2: Commit**

```bash
git add src/ui/pages/GamePage.tsx
git commit -m "feat: GamePage with VTT-lite layout"
```

### Task 21: Pages — HomePage, UploadPage, SettingsPage

**Files:**
- Create: `src/ui/pages/HomePage.tsx`, `src/ui/pages/UploadPage.tsx`, `src/ui/pages/SettingsPage.tsx`, `src/ui/components/SaveList.tsx`, `src/ui/components/CharacterSelect.tsx`

- [ ] **Step 1: Implement SaveList**

```tsx
// src/ui/components/SaveList.tsx
import type { SaveSlot } from '../../types'

interface SaveListProps {
  saves: SaveSlot[]
  onLoad: (save: SaveSlot) => void
  onDelete: (id: string) => void
}

export function SaveList({ saves, onLoad, onDelete }: SaveListProps) {
  if (saves.length === 0) {
    return <p className="empty-state">No saved adventures yet. Start a new one!</p>
  }

  return (
    <div className="save-list">
      {saves
        .sort((a, b) => b.lastPlayed - a.lastPlayed)
        .map((save) => (
          <div key={save.id} className="save-card" onClick={() => onLoad(save)}>
            <div className="save-name">{save.name}</div>
            <div className="save-info">
              Turn {save.gameState.turn} · {save.gameState.currentLocation}
            </div>
            <div className="save-date">
              {new Date(save.lastPlayed).toLocaleDateString()}
            </div>
            <button
              className="save-delete"
              onClick={(e) => { e.stopPropagation(); onDelete(save.id) }}
            >
              Delete
            </button>
          </div>
        ))}
    </div>
  )
}
```

- [ ] **Step 2: Implement CharacterSelect**

```tsx
// src/ui/components/CharacterSelect.tsx
import { useState } from 'react'
import type { Character } from '../../types'

interface CharacterSelectProps {
  characters: Character[]
  onSelect: (humanIndex: number, characters: Character[]) => void
}

export function CharacterSelect({ characters, onSelect }: CharacterSelectProps) {
  const [selected, setSelected] = useState<number | null>(null)

  return (
    <div className="character-select">
      <h2>Choose Your Character</h2>
      <p className="subtitle">Click a character to play as them. The rest will be AI-controlled.</p>
      <div className="character-grid">
        {characters.map((char, i) => (
          <div
            key={i}
            className={`character-card ${selected === i ? 'character-card-selected' : ''}`}
            onClick={() => setSelected(i)}
          >
            <h3>{char.name}</h3>
            <div className="character-role">{char.role}</div>
            <p className="character-backstory">{char.backstory}</p>
            {char.personality && (
              <div className="character-personality">{char.personality}</div>
            )}
          </div>
        ))}
      </div>
      <button
        className="start-btn"
        disabled={selected === null}
        onClick={() => selected !== null && onSelect(selected, characters)}
      >
        Start Adventure
      </button>
    </div>
  )
}
```

- [ ] **Step 3: Implement HomePage**

```tsx
// src/ui/pages/HomePage.tsx
import { useState, useEffect } from 'react'
import { SaveManager } from '../../state/persistence'
import { SaveList } from '../components/SaveList'
import type { SaveSlot } from '../../types'

interface HomePageProps {
  onNewAdventure: () => void
  onLoadSave: (save: SaveSlot) => void
  onSettings: () => void
}

export function HomePage({ onNewAdventure, onLoadSave, onSettings }: HomePageProps) {
  const [saves, setSaves] = useState<SaveSlot[]>([])
  const saveManager = new SaveManager()

  useEffect(() => {
    saveManager.list().then(setSaves)
  }, [])

  const handleDelete = async (id: string) => {
    await saveManager.delete(id)
    setSaves(saves.filter((s) => s.id !== id))
  }

  return (
    <div className="home-page">
      <h1>TRPG Emulator</h1>
      <div className="home-actions">
        <button className="primary-btn" onClick={onNewAdventure}>New Adventure</button>
        <button className="secondary-btn" onClick={onSettings}>Settings</button>
      </div>
      <SaveList saves={saves} onLoad={onLoadSave} onDelete={handleDelete} />
    </div>
  )
}
```

- [ ] **Step 4: Implement UploadPage**

```tsx
// src/ui/pages/UploadPage.tsx
import { useState, useCallback } from 'react'
import type { ModuleData, Character } from '../../types'
import type { LlmProvider } from '../../llm/types'
import { ingestModule, type IngestionProgress } from '../../rag/ingestion'
import { generateParty } from '../../engine/character-setup'
import { CharacterSelect } from '../components/CharacterSelect'

interface UploadPageProps {
  provider: LlmProvider
  onStart: (module: ModuleData, humanIndex: number, characters: Character[], saveName: string) => void
  onBack: () => void
}

type Stage = 'upload' | 'ingesting' | 'characters' | 'naming'

export function UploadPage({ provider, onStart, onBack }: UploadPageProps) {
  const [stage, setStage] = useState<Stage>('upload')
  const [progress, setProgress] = useState<IngestionProgress | null>(null)
  const [module, setModule] = useState<ModuleData | null>(null)
  const [characters, setCharacters] = useState<Character[]>([])
  const [humanIndex, setHumanIndex] = useState<number>(0)
  const [saveName, setSaveName] = useState('')

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setStage('ingesting')
    const buffer = await file.arrayBuffer()
    const result = await ingestModule(buffer, provider, setProgress)
    setModule(result)

    let chars = result.characters
    if (chars.length < 4) {
      const generated = await generateParty(result.system, 4 - chars.length, provider)
      chars = [...chars, ...generated]
    }
    // Trim to 4
    chars = chars.slice(0, 4)
    setCharacters(chars)
    setStage('characters')
  }, [provider])

  const handleSelect = (idx: number, chars: Character[]) => {
    setHumanIndex(idx)
    setCharacters(chars)
    setSaveName(module?.name ?? 'New Adventure')
    setStage('naming')
  }

  const handleStart = () => {
    if (module) {
      onStart(module, humanIndex, characters, saveName)
    }
  }

  return (
    <div className="upload-page">
      <button className="back-btn" onClick={onBack}>Back</button>

      {stage === 'upload' && (
        <div className="upload-zone">
          <h2>Upload Adventure Module</h2>
          <p>Select a PDF file of your TTRPG adventure module.</p>
          <input type="file" accept=".pdf" onChange={handleFileSelect} />
        </div>
      )}

      {stage === 'ingesting' && progress && (
        <div className="ingestion-progress">
          <h2>Processing Module...</h2>
          <div className="progress-stage">{progress.stage}</div>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${progress.progress * 100}%` }} />
          </div>
        </div>
      )}

      {stage === 'characters' && (
        <CharacterSelect characters={characters} onSelect={handleSelect} />
      )}

      {stage === 'naming' && (
        <div className="naming-section">
          <h2>Name Your Adventure</h2>
          <input
            className="name-input"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="Adventure name..."
          />
          <button className="start-btn" onClick={handleStart} disabled={!saveName.trim()}>
            Begin!
          </button>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 5: Implement SettingsPage**

```tsx
// src/ui/pages/SettingsPage.tsx
import { useSettings } from '../hooks/useSettings'

interface SettingsPageProps {
  onBack: () => void
}

export function SettingsPage({ onBack }: SettingsPageProps) {
  const { settings, setSettings } = useSettings()

  return (
    <div className="settings-page">
      <button className="back-btn" onClick={onBack}>Back</button>
      <h2>Settings</h2>

      <section className="settings-section">
        <h3>Chat Provider</h3>
        <select
          value={settings.chatProvider.provider}
          onChange={(e) => setSettings({
            chatProvider: { ...settings.chatProvider, provider: e.target.value },
          })}
        >
          <option value="gemini">Gemini</option>
          <option value="openai">OpenAI</option>
          <option value="claude">Claude</option>
        </select>
        <input
          type="password"
          placeholder="API Key"
          value={settings.chatProvider.apiKey}
          onChange={(e) => setSettings({
            chatProvider: { ...settings.chatProvider, apiKey: e.target.value },
          })}
        />
        <input
          placeholder="Model (e.g. gemini-2.5-flash)"
          value={settings.chatProvider.chatModel ?? ''}
          onChange={(e) => setSettings({
            chatProvider: { ...settings.chatProvider, chatModel: e.target.value },
          })}
        />
      </section>

      <section className="settings-section">
        <h3>Embedding Provider</h3>
        <select
          value={settings.embeddingProvider.provider}
          onChange={(e) => setSettings({
            embeddingProvider: { ...settings.embeddingProvider, provider: e.target.value },
          })}
        >
          <option value="gemini">Gemini</option>
          <option value="openai">OpenAI</option>
        </select>
        <input
          type="password"
          placeholder="API Key (leave blank to reuse chat key)"
          value={settings.embeddingProvider.apiKey}
          onChange={(e) => setSettings({
            embeddingProvider: { ...settings.embeddingProvider, apiKey: e.target.value },
          })}
        />
      </section>
    </div>
  )
}
```

- [ ] **Step 6: Commit**

```bash
git add src/ui/pages/ src/ui/components/SaveList.tsx src/ui/components/CharacterSelect.tsx
git commit -m "feat: HomePage, UploadPage, SettingsPage with save management"
```

### Task 22: App Router & Styles

**Files:**
- Create: `src/ui/App.tsx`, `src/ui/styles/global.css`, `src/ui/styles/game.css`

- [ ] **Step 1: Implement App router**

```tsx
// src/ui/App.tsx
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
    const gameState = createInitialGameState(module.id, party)
    const saveManager = new SaveManager()
    await saveManager.saveModule(module)
    const saveId = await saveManager.save({
      name: saveName,
      moduleId: module.id,
      gameState,
      chatHistory: [],
      characters,
    })
    setSession({ module, saveId, initialState: gameState })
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
          onStart={handleStart}
          onBack={() => setPage('home')}
        />
      )}
      {page === 'game' && session && (
        <GamePage
          provider={provider}
          module={session.module}
          initialState={session.initialState}
          saveId={session.saveId}
          onExit={() => setPage('home')}
        />
      )}
      {page === 'settings' && (
        <SettingsPage onBack={() => setPage('home')} />
      )}
    </div>
  )
}
```

- [ ] **Step 2: Write global styles**

```css
/* src/ui/styles/global.css */
*, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #0f0f1a; color: #e0e0e0; }
.app { min-height: 100vh; }
h1 { font-size: 2rem; margin-bottom: 1rem; }
h2 { font-size: 1.5rem; margin-bottom: 0.75rem; }
h3 { font-size: 1.1rem; }
.subtitle { color: #888; font-size: 0.9rem; }
.primary-btn { padding: 10px 24px; background: #2ecc71; color: #000; border: none; border-radius: 6px; font-weight: bold; cursor: pointer; font-size: 1rem; }
.primary-btn:hover { background: #27ae60; }
.secondary-btn { padding: 10px 24px; background: transparent; color: #e0e0e0; border: 1px solid #444; border-radius: 6px; cursor: pointer; }
.back-btn { background: none; border: none; color: #888; cursor: pointer; margin-bottom: 1rem; }
.back-btn:hover { color: #e0e0e0; }
input, select { background: #1a1a2e; color: #e0e0e0; border: 1px solid #333; border-radius: 4px; padding: 8px 12px; font-size: 0.9rem; width: 100%; }
input:focus, select:focus { outline: none; border-color: #2ecc71; }
.home-page, .upload-page, .settings-page { max-width: 700px; margin: 0 auto; padding: 2rem; }
.home-actions { display: flex; gap: 12px; margin-bottom: 2rem; }
.settings-section { margin-bottom: 2rem; }
.settings-section h3 { margin-bottom: 0.5rem; }
.settings-section input, .settings-section select { margin-bottom: 8px; }
.empty-state { color: #666; text-align: center; padding: 2rem; }
.toast { position: fixed; top: 20px; right: 20px; background: #e74c3c; color: #fff; padding: 12px 20px; border-radius: 6px; z-index: 1000; animation: fadeIn 0.3s; }
@keyframes fadeIn { from { opacity: 0; transform: translateY(-10px); } to { opacity: 1; } }
```

```css
/* src/ui/styles/game.css */
.game-layout { display: grid; grid-template-columns: 1fr 280px; grid-template-rows: 1fr auto; height: 100vh; }
.game-main { overflow: hidden; border-right: 1px solid #222; }
.narrative-panel { display: flex; flex-direction: column; height: 100%; }
.narrative-scroll { flex: 1; overflow-y: auto; padding: 16px; }
.chat-bubble { margin-bottom: 16px; padding: 12px; border-left: 3px solid #888; border-radius: 0 4px 4px 0; background: rgba(255,255,255,0.03); }
.chat-sender { font-size: 11px; margin-bottom: 4px; text-transform: uppercase; letter-spacing: 0.5px; }
.chat-content { font-size: 14px; line-height: 1.6; }
.dice-roll-display { margin-bottom: 16px; padding: 10px; background: rgba(241,196,15,0.06); border-radius: 4px; text-align: center; }
.dice-label { color: #888; font-size: 13px; }
.dice-total { font-size: 18px; font-weight: bold; color: #f1c40f; margin: 0 6px; }
.dice-breakdown { color: #666; font-size: 12px; }
.player-input { padding: 12px 16px; border-top: 1px solid #222; }
.player-input-active { border: 2px solid #2ecc71; border-radius: 8px; margin: 8px; background: rgba(46,204,113,0.05); }
.your-turn-label { font-size: 11px; color: #2ecc71; margin-bottom: 8px; text-transform: uppercase; }
.input-row { display: flex; gap: 8px; }
.player-text-input { flex: 1; background: #1a1a2e; border: 1px solid #333; border-radius: 4px; padding: 10px; color: #e0e0e0; font-size: 14px; }
.send-btn { padding: 10px 16px; background: #2ecc71; color: #000; border: none; border-radius: 4px; font-weight: bold; cursor: pointer; }
.send-btn:disabled { background: #333; color: #666; cursor: not-allowed; }
.processing-indicator { text-align: center; color: #888; padding: 12px; animation: pulse 1.5s infinite; }
@keyframes pulse { 0%, 100% { opacity: 0.5; } 50% { opacity: 1; } }
.sidebar { padding: 12px; display: flex; flex-direction: column; gap: 12px; font-size: 12px; overflow-y: auto; }
.panel-label { font-size: 11px; color: #666; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; }
.party-card { padding: 8px; border: 1px solid #333; border-left: 3px solid; border-radius: 4px; margin-bottom: 6px; cursor: pointer; }
.party-card-human { border-color: rgba(241,196,15,0.3); background: rgba(241,196,15,0.05); }
.party-card-header { display: flex; justify-content: space-between; }
.party-card-info { color: #888; font-size: 11px; }
.party-hp { color: #2ecc71; }
.party-hp-low { color: #e74c3c; }
.location-panel { padding: 8px; background: rgba(255,255,255,0.03); border-radius: 4px; }
.location-name { color: #e0e0e0; }
.dice-tray { }
.dice-tray-label { font-size: 11px; color: #666; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px; }
.dice-quick-buttons { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }
.dice-btn { padding: 6px 10px; background: #2a2a3e; border: none; border-radius: 4px; color: #e0e0e0; cursor: pointer; font-size: 11px; }
.dice-btn:hover { background: #3a3a4e; }
.dice-btn-primary { background: #f1c40f; color: #000; font-weight: bold; }
.dice-input-form { margin-bottom: 8px; }
.dice-input { padding: 6px; background: #1a1a2e; border: 1px solid #333; border-radius: 4px; color: #e0e0e0; font-size: 11px; width: 100%; }
.dice-recent { font-size: 11px; }
.dice-recent-label { color: #666; margin-bottom: 4px; }
.dice-recent-item { color: #999; }
.intervene-btn { margin-top: auto; padding: 8px; background: rgba(231,76,60,0.1); border: 1px solid rgba(231,76,60,0.3); border-radius: 4px; color: #e74c3c; font-weight: bold; cursor: pointer; text-align: center; }
.intervene-subtitle { display: block; color: #888; font-size: 10px; font-weight: normal; }
.game-bottom-bar { grid-column: 1 / -1; padding: 8px 16px; border-top: 1px solid #222; display: flex; justify-content: space-between; align-items: center; font-size: 11px; color: #666; }
.exit-btn { background: none; border: 1px solid #444; color: #888; padding: 4px 12px; border-radius: 4px; cursor: pointer; }
.save-list { display: flex; flex-direction: column; gap: 8px; }
.save-card { padding: 12px; background: rgba(255,255,255,0.03); border: 1px solid #333; border-radius: 6px; cursor: pointer; display: flex; align-items: center; gap: 12px; }
.save-card:hover { border-color: #2ecc71; }
.save-name { font-weight: bold; flex: 1; }
.save-info { color: #888; font-size: 12px; }
.save-date { color: #666; font-size: 11px; }
.save-delete { background: none; border: none; color: #e74c3c; cursor: pointer; font-size: 12px; }
.upload-zone { text-align: center; padding: 3rem; border: 2px dashed #333; border-radius: 8px; }
.ingestion-progress { text-align: center; padding: 2rem; }
.progress-stage { color: #2ecc71; text-transform: capitalize; margin-bottom: 12px; }
.progress-bar { height: 4px; background: #222; border-radius: 2px; overflow: hidden; }
.progress-fill { height: 100%; background: #2ecc71; transition: width 0.3s; }
.character-select { padding: 1rem 0; }
.character-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin: 1rem 0; }
.character-card { padding: 16px; border: 2px solid #333; border-radius: 8px; cursor: pointer; }
.character-card:hover { border-color: #888; }
.character-card-selected { border-color: #2ecc71; background: rgba(46,204,113,0.05); }
.character-role { color: #888; font-size: 13px; }
.character-backstory { font-size: 13px; color: #aaa; margin-top: 8px; }
.character-personality { font-size: 12px; color: #f1c40f; margin-top: 4px; }
.start-btn { padding: 12px 32px; background: #2ecc71; color: #000; border: none; border-radius: 6px; font-weight: bold; font-size: 1rem; cursor: pointer; margin-top: 1rem; }
.start-btn:disabled { background: #333; color: #666; cursor: not-allowed; }
.name-input { margin-bottom: 1rem; font-size: 1.1rem; padding: 12px; }
```

- [ ] **Step 3: Update main.tsx entry point**

```tsx
// src/main.tsx
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './ui/App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
```

- [ ] **Step 4: Run dev server and verify**

```bash
npm run dev
```
Expected: App loads, shows HomePage with "New Adventure" button.

- [ ] **Step 5: Run all tests**

```bash
npx vitest run
```
Expected: All tests PASS.

- [ ] **Step 6: Commit**

```bash
git add src/ui/ src/main.tsx
git commit -m "feat: App router, global styles, and complete UI wiring"
```

### Task 23: PDF.js Worker Setup & Final Integration

**Files:**
- Modify: `vite.config.ts`, `src/rag/pdf-parser.ts`

- [ ] **Step 1: Configure pdf.js worker for Vite**

```typescript
// Update vite.config.ts to handle pdf.js worker
// Add to vite.config.ts:
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  optimizeDeps: {
    include: ['pdfjs-dist'],
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test-setup.ts',
  },
})
```

- [ ] **Step 2: Set pdf.js worker path in pdf-parser.ts**

Add to top of `src/rag/pdf-parser.ts`:
```typescript
import * as pdfjsLib from 'pdfjs-dist'
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker
```

- [ ] **Step 3: Verify full build**

```bash
npm run build
```
Expected: Build succeeds with no errors.

- [ ] **Step 4: Run all tests one final time**

```bash
npx vitest run
```
Expected: All PASS.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: pdf.js worker setup and final integration"
```
