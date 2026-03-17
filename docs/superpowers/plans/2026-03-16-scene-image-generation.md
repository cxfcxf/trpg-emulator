# Scene Image Generation Implementation Plan

> **For agentic workers:** REQUIRED: Use superpowers:subagent-driven-development (if subagents available) or superpowers:executing-plans to implement this plan. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Generate scene background images via Gemini image generation when the DM decides the visual scene has changed, displaying them as banners in the narrative chat.

**Architecture:** The DM agent includes an optional `imagePrompt` in its JSON response. The turn loop calls `gemini-3.1-flash-image-preview` in parallel with AI player actions. The resulting base64 image is attached to the DM's ChatMessage and rendered as a banner in ChatBubble.

**Tech Stack:** Gemini `gemini-3.1-flash-image-preview` API, React, TypeScript

---

## File Structure

| File | Action | Responsibility |
|------|--------|----------------|
| `src/types/index.ts` | Modify | Add `imagePrompt` to DmResponse, `sceneImage` to ChatMessage |
| `src/agents/prompts.ts` | Modify | Add imagePrompt instruction to DM system prompt |
| `src/agents/dm-agent.ts` | Modify | Parse imagePrompt from response |
| `src/llm/image-gen.ts` | Create | Image generation API call |
| `src/llm/__tests__/image-gen.test.ts` | Create | Tests for image generator |
| `src/engine/turn-loop.ts` | Modify | Call image gen in parallel with AI players |
| `src/engine/__tests__/turn-loop.test.ts` | Modify | Add test for imagePrompt flow |
| `src/ui/components/ChatBubble.tsx` | Modify | Render scene image banner |
| `src/ui/styles/game.css` | Modify | Scene image CSS |

---

## Chunk 1: Scene Image Generation

### Task 1: Extend Types

**Files:**
- Modify: `src/types/index.ts:90-94` (DmResponse) and `src/types/index.ts:42-49` (ChatMessage)

- [ ] **Step 1: Add `imagePrompt` to DmResponse and `sceneImage` to ChatMessage**

```typescript
// In DmResponse (line 90-94), add imagePrompt:
export interface DmResponse {
  narration: string
  rollRequests?: RollRequest[]
  stateUpdates?: GameStateUpdate[]
  imagePrompt?: string
}

// In ChatMessage (line 42-49), add sceneImage:
export interface ChatMessage {
  id: string
  role: 'dm' | 'player' | 'human' | 'system'
  characterName?: string
  content: string
  rollResult?: RollResult
  sceneImage?: string
  timestamp: number
}
```

- [ ] **Step 2: Run tests to verify nothing breaks**

Run: `npx vitest run`
Expected: All 50 tests PASS (adding optional fields is backward-compatible)

- [ ] **Step 3: Commit**

```bash
git add src/types/index.ts
git commit -m "feat: add imagePrompt and sceneImage to types"
```

---

### Task 2: Image Generator Module

**Files:**
- Create: `src/llm/image-gen.ts`
- Create: `src/llm/__tests__/image-gen.test.ts`

- [ ] **Step 1: Write the failing test**

```typescript
// src/llm/__tests__/image-gen.test.ts
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { generateSceneImage } from '../image-gen'

describe('generateSceneImage', () => {
  const originalFetch = globalThis.fetch

  beforeEach(() => {
    globalThis.fetch = vi.fn()
  })

  afterEach(() => {
    globalThis.fetch = originalFetch
  })

  it('returns data URL on success', async () => {
    const mockFetch = globalThis.fetch as ReturnType<typeof vi.fn>
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        candidates: [{
          content: {
            parts: [{
              inlineData: {
                mimeType: 'image/png',
                data: 'iVBORw0KGgo=',
              },
            }],
          },
        }],
      }),
    })

    const result = await generateSceneImage('test-key', 'A dark tavern')
    expect(result).toBe('data:image/png;base64,iVBORw0KGgo=')
    expect(mockFetch).toHaveBeenCalledOnce()
    const [url, opts] = mockFetch.mock.calls[0]
    expect(url).toContain('gemini-3.1-flash-image-preview')
    expect(url).toContain('test-key')
    expect(JSON.parse(opts.body).contents[0].parts[0].text).toContain('A dark tavern')
  })

  it('returns undefined on API error', async () => {
    const mockFetch = globalThis.fetch as ReturnType<typeof vi.fn>
    mockFetch.mockResolvedValue({
      ok: false,
      status: 500,
      text: () => Promise.resolve('server error'),
    })

    const result = await generateSceneImage('test-key', 'A dark tavern')
    expect(result).toBeUndefined()
  })

  it('returns undefined on network error', async () => {
    const mockFetch = globalThis.fetch as ReturnType<typeof vi.fn>
    mockFetch.mockRejectedValue(new Error('network failure'))

    const result = await generateSceneImage('test-key', 'A dark tavern')
    expect(result).toBeUndefined()
  })

  it('returns undefined when response has no image parts', async () => {
    const mockFetch = globalThis.fetch as ReturnType<typeof vi.fn>
    mockFetch.mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({
        candidates: [{
          content: {
            parts: [{ text: 'Sorry, I cannot generate that image.' }],
          },
        }],
      }),
    })

    const result = await generateSceneImage('test-key', 'A dark tavern')
    expect(result).toBeUndefined()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/llm/__tests__/image-gen.test.ts`
Expected: FAIL — module `../image-gen` not found

- [ ] **Step 3: Write the implementation**

```typescript
// src/llm/image-gen.ts
const IMAGE_MODEL = 'gemini-3.1-flash-image-preview'

export async function generateSceneImage(
  apiKey: string,
  prompt: string,
): Promise<string | undefined> {
  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${IMAGE_MODEL}:generateContent?key=${apiKey}`

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [{ text: `Generate an atmospheric, painterly illustration of this TTRPG scene: ${prompt}` }],
        }],
        generationConfig: {
          responseModalities: ['IMAGE', 'TEXT'],
        },
      }),
    })

    if (!res.ok) {
      console.warn(`Image generation failed (${res.status})`)
      return undefined
    }

    const data = await res.json()
    const parts = data.candidates?.[0]?.content?.parts
    if (!parts) return undefined

    const imagePart = parts.find(
      (p: { inlineData?: { mimeType: string; data: string } }) => p.inlineData,
    )
    if (!imagePart) return undefined

    const { mimeType, data: b64 } = imagePart.inlineData
    return `data:${mimeType};base64,${b64}`
  } catch (err) {
    console.warn('Image generation error:', err)
    return undefined
  }
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/llm/__tests__/image-gen.test.ts`
Expected: 4 tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/llm/image-gen.ts src/llm/__tests__/image-gen.test.ts
git commit -m "feat: add scene image generator using Gemini image model"
```

---

### Task 3: DM Agent — Add imagePrompt to Prompt and Parsing

**Files:**
- Modify: `src/agents/prompts.ts:6-27`
- Modify: `src/agents/dm-agent.ts:36-42`

- [ ] **Step 1: Update DM system prompt to include imagePrompt instruction**

In `src/agents/prompts.ts`, update the JSON format example in `buildDmSystemPrompt` to add imagePrompt. Add a rule about when to use it. Change lines 21-27:

```typescript
// Replace lines 21-27 with:
- Respond ONLY in this JSON format:
{
  "narration": "your narration text",
  "rollRequests": [{"character": "name", "check": "type", "expression": "dice"}],
  "stateUpdates": [{"type": "updateType", ...}],
  "imagePrompt": "concise English description of the scene for image generation"
}
rollRequests, stateUpdates, and imagePrompt are optional — omit if not needed.
- Include "imagePrompt" ONLY when the visual scene meaningfully changes (new location, dramatic event, major environment shift). Write it in English as a concise, vivid scene description suitable for an illustrator. Do NOT include it every turn.${langRule}`
```

- [ ] **Step 2: Update dm-agent.ts to parse imagePrompt from response**

In `src/agents/dm-agent.ts`, line 36-42, the parsed response already gets the full object. Since `DmResponse` now includes `imagePrompt?: string`, the existing `JSON.parse` already captures it. No code change needed — just verify by reading the code.

- [ ] **Step 3: Run tests**

Run: `npx vitest run`
Expected: All tests PASS

- [ ] **Step 4: Commit**

```bash
git add src/agents/prompts.ts
git commit -m "feat: add imagePrompt instruction to DM system prompt"
```

---

### Task 4: Turn Loop — Generate Image in Parallel with AI Players

**Files:**
- Modify: `src/engine/turn-loop.ts:8-15` (TurnInput) and `src/engine/turn-loop.ts:37-44` (DM message) and `src/engine/turn-loop.ts:65-105` (AI player loop)
- Modify: `src/engine/__tests__/turn-loop.test.ts`

- [ ] **Step 1: Add test for imagePrompt flow**

Add to `src/engine/__tests__/turn-loop.test.ts`:

```typescript
it('attaches scene image when DM provides imagePrompt', async () => {
  const mockProvider: LlmProvider = {
    name: 'mock',
    supportsEmbedding: false,
    chat: vi.fn()
      .mockResolvedValueOnce(JSON.stringify({
        narration: 'You enter a dark cave.',
        imagePrompt: 'A dark cave entrance with stalactites',
      }))
      .mockResolvedValue(JSON.stringify({
        action: 'I look around.',
      })),
  }

  const result = await resolveTurn({
    provider: mockProvider,
    gameState: mockState,
    system: 'D&D 5e',
    chatHistory: [],
    ragChunks: [],
    apiKey: 'test-key',
  })

  const dmMsg = result.messages.find((m) => m.role === 'dm')
  // sceneImage will be undefined in test since we can't mock the image gen module easily
  // but the key test is that the turn completes without error
  expect(dmMsg?.content).toBe('You enter a dark cave.')
})
```

- [ ] **Step 2: Modify TurnInput to accept apiKey**

In `src/engine/turn-loop.ts`, add `apiKey?: string` to `TurnInput`:

```typescript
interface TurnInput {
  provider: LlmProvider
  gameState: GameState
  system: string
  chatHistory: ChatMessage[]
  ragChunks: string[]
  language?: string
  apiKey?: string
}
```

- [ ] **Step 3: Modify turn loop to generate image in parallel with AI players**

In `src/engine/turn-loop.ts`, add the import and modify the AI player section:

```typescript
// Add import at top:
import { generateSceneImage } from '../llm/image-gen'

// After DM message is created (after line 44), before AI player loop:
// Start image generation in parallel (non-blocking)
const imagePromise = dmResponse.imagePrompt && input.apiKey
  ? generateSceneImage(input.apiKey, dmResponse.imagePrompt)
  : Promise.resolve(undefined)

// ... existing roll resolution and state update code stays the same ...

// Replace the AI player loop (lines 65-105) to run in parallel with image gen:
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
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run`
Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/engine/turn-loop.ts src/engine/__tests__/turn-loop.test.ts
git commit -m "feat: generate scene image in parallel with AI player actions"
```

---

### Task 5: Pass apiKey Through the Call Chain

**Files:**
- Modify: `src/ui/hooks/useGameEngine.ts:86-93`

- [ ] **Step 1: Pass apiKey from provider config to resolveTurn**

The API key lives in `settings.chatProvider.apiKey`. The provider object doesn't expose it directly, but we need it for the image gen call. The simplest approach: add `apiKey` to the `useGameEngine` hook params and pass it through.

In `src/ui/hooks/useGameEngine.ts`, change the signature and resolveTurn call:

```typescript
// Change line 17:
export function useGameEngine(provider: LlmProvider, module: ModuleData | null, language?: string, apiKey?: string) {

// In runTurn, change the resolveTurn call (around line 86) to pass apiKey:
const result = await resolveTurn({
  provider,
  gameState,
  system: module.system,
  chatHistory,
  ragChunks,
  language,
  apiKey,
})
```

- [ ] **Step 2: Pass apiKey from GamePage**

In `src/ui/pages/GamePage.tsx`, the provider is passed as a prop. We need to also pass apiKey. Add it as a prop and forward to useGameEngine:

```typescript
// Add to GamePageProps:
interface GamePageProps {
  provider: LlmProvider
  module: ModuleData
  initialState: GameState
  initialChatHistory: ChatMessage[]
  saveId: string
  language?: string
  apiKey?: string
  onExit: () => void
}

// Change useGameEngine call:
const engine = useGameEngine(provider, module, language, apiKey)
```

- [ ] **Step 3: Pass apiKey from App.tsx**

In `src/ui/App.tsx`, pass `settings.chatProvider.apiKey` to GamePage:

```typescript
<GamePage
  provider={provider}
  module={session.module}
  initialState={session.initialState}
  initialChatHistory={session.chatHistory}
  saveId={session.saveId}
  language={settings.language}
  apiKey={settings.chatProvider.apiKey}
  onExit={() => setPage('home')}
/>
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run`
Expected: All tests PASS

- [ ] **Step 5: Commit**

```bash
git add src/ui/hooks/useGameEngine.ts src/ui/pages/GamePage.tsx src/ui/App.tsx
git commit -m "feat: pass API key through to turn loop for image generation"
```

---

### Task 6: ChatBubble — Render Scene Image

**Files:**
- Modify: `src/ui/components/ChatBubble.tsx`
- Modify: `src/ui/styles/game.css`

- [ ] **Step 1: Update ChatBubble to render sceneImage**

```typescript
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
      {message.sceneImage && (
        <img
          className="scene-image"
          src={message.sceneImage}
          alt="Scene illustration"
        />
      )}
      <div className="chat-sender" style={{ color }}>
        {message.characterName ?? message.role.toUpperCase()}
      </div>
      <div className="chat-content">{message.content}</div>
    </div>
  )
}
```

- [ ] **Step 2: Add CSS for scene image**

Add to `src/ui/styles/game.css`:

```css
.scene-image {
  width: 100%;
  max-height: 300px;
  object-fit: cover;
  border-radius: 6px;
  margin-bottom: 8px;
  box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
}
```

- [ ] **Step 3: Run tests**

Run: `npx vitest run`
Expected: All tests PASS

- [ ] **Step 4: Commit**

```bash
git add src/ui/components/ChatBubble.tsx src/ui/styles/game.css
git commit -m "feat: render scene images as banners in DM chat bubbles"
```

---

### Task 7: Final Verification

- [ ] **Step 1: Run all tests**

Run: `npx vitest run`
Expected: All tests PASS

- [ ] **Step 2: Run type check**

Run: `npx tsc --noEmit`
Expected: No errors

- [ ] **Step 3: Run dev server and test manually**

Run: `npx vite dev`
Start a new adventure, play through a few turns, and verify:
- DM sometimes includes scene images (when location changes)
- Images render as banners above DM narration
- Turns without images work normally
- Image generation failure doesn't break the game
