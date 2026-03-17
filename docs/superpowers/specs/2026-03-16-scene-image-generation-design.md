# Scene Image Generation Design

## Goal

Generate scene background images using Gemini's image generation model when the DM describes a visually significant scene change, displayed as a banner/background in the narrative panel.

## Architecture

The DM agent decides when a scene image is appropriate by including an optional `imagePrompt` field in its JSON response. When present, the turn loop calls `gemini-3.1-flash-image-preview` to generate the image and attaches it to the DM's chat message for rendering.

## Components

### 1. DM Agent Changes

- Add `imagePrompt?: string` to `DmResponse` type in `src/types/index.ts`
- Add rule to DM system prompt in `src/agents/prompts.ts`: "When the scene changes visually (new location, dramatic event, significant environment shift), include an `imagePrompt` field with a concise English description for image generation. Don't include it every turn — only when the visual scene meaningfully changes."
- Parse `imagePrompt` from DM response in `src/agents/dm-agent.ts`

### 2. Image Generator Module

- New file: `src/llm/image-gen.ts`
- Single function: `generateSceneImage(apiKey: string, prompt: string): Promise<string>`
- Calls Gemini `gemini-3.1-flash-image-preview` model with the prompt
- Request asks for image output, response contains inline image data
- Returns base64 data URL (`data:image/png;base64,...`)
- On failure: returns `undefined` (non-blocking, image is optional)

### 3. Chat Message Extension

- Add `sceneImage?: string` to `ChatMessage` type in `src/types/index.ts`
- Field holds base64 data URL when present

### 4. Turn Loop Integration

- In `src/engine/turn-loop.ts`, after DM narration:
  - If `dmResponse.imagePrompt` exists, call `generateSceneImage()`
  - Run image generation in parallel with AI player actions (Promise.all)
  - Attach result to the DM ChatMessage's `sceneImage` field

### 5. UI Rendering

- In `src/ui/components/ChatBubble.tsx`:
  - When a DM message has `sceneImage`, render an `<img>` element as a scene banner above the narration text
  - Style: full-width, rounded corners, slight shadow, max-height constrained
- CSS in `src/ui/styles/game.css`

### 6. API Key

- Reuse the existing Gemini API key from settings (same key works for all Gemini models)
- The API key is passed through the provider config, accessible in the turn loop

## Non-Goals

- **No image persistence** — images are not saved to IndexedDB. On save reload, messages won't have images. This avoids bloating storage with large base64 strings.
- **No user-configurable toggle** — can be added later if needed
- **No image caching** — each generation is one-shot

## Data Flow

```
DM Agent → DmResponse { narration, imagePrompt: "A dark tavern lit by candles..." }
    │
    ├─ Create DM ChatMessage { content: narration }
    │
    ├─ Promise.all([
    │     generateSceneImage(apiKey, imagePrompt),  // parallel
    │     ...aiPlayerActions                         // parallel
    │   ])
    │
    └─ Attach result: dmMessage.sceneImage = dataUrl

ChatBubble renders:
    ┌─────────────────────────┐
    │  [Scene Image Banner]   │
    │                         │
    │  DM narration text...   │
    └─────────────────────────┘
```
