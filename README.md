# TRPG Emulator

A browser-based tabletop RPG emulator that uses AI agents to run full D&D 5e sessions. Upload a PDF adventure module, and the app generates a party, runs a DM, and plays through the story — or take control of a character yourself.

## Features

- **AI Dungeon Master** — narrates scenes, manages combat, tracks game state, calls for dice rolls
- **AI Player Agents** — each party member acts in character with their own personality and backstory
- **PDF Module Ingestion** — upload any adventure PDF; the app chunks, embeds, and retrieves relevant content via RAG
- **D&D 5e Character Generation** — Level 1 party with proper stats, subraces, backgrounds, and balanced roles (Forgotten Realms)
- **Character Avatars** — AI-generated portraits displayed in chat and party panel
- **Scene Image Generation** — optional AI-generated scene banners (one per location to save costs)
- **Dice Engine** — standard notation parsing (e.g. `2d6+3`, `1d20`), advantage/disadvantage
- **Death & Survival** — unconsciousness at 0 HP, death saves, TPK recovery, rest healing
- **Auto-Play Controls** — Agent Auto (AI plays your character) and Turn Auto (auto-advance turns), independently toggleable
- **Smart Auto-Scroll** — stays at bottom during streaming, respects manual scroll-up, "jump to latest" button
- **Save/Load** — persist sessions to IndexedDB with multiple save slots
- **Multi-Provider LLM Support** — Gemini, OpenAI, and Claude for chat; Gemini for image generation
- **Adjustable Chat Font Size** — A-/A+ controls in the game UI
- **Multi-Language** — English, 中文, 日本語, 한국어

## Tech Stack

- **Frontend**: React 19 + TypeScript, Vite
- **Storage**: IndexedDB (via `idb`)
- **PDF Parsing**: `pdfjs-dist`
- **RAG**: in-browser vector store with cosine similarity search
- **Testing**: Vitest + Testing Library + jsdom
- **LLM Providers**: Gemini, OpenAI, Claude (configurable per provider type)

## Getting Started

```bash
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

### Configuration

Go to **Settings** in the app to configure:

1. **Chat Provider** — select Gemini/OpenAI/Claude, enter API key and model
2. **Embedding Provider** — for RAG vector embeddings
3. **Image Generation** — disabled by default; uses Gemini `gemini-3.1-flash-image-preview`
4. **Language** — UI and AI response language

### Playing

1. Upload a D&D adventure module PDF
2. The app ingests the PDF, generates a balanced Level 1 party
3. Pick your character (or let AI control all of them)
4. Play through the adventure with AI DM and players

## Project Structure

```
src/
├── agents/        # DM and player agent logic, system prompts
├── dice/          # Dice notation parser and roller
├── engine/        # Turn loop, character generation
├── llm/           # LLM provider abstraction, image generation
├── rag/           # PDF parsing, chunking, vector store, ingestion
├── state/         # Game state management, IndexedDB persistence
├── types/         # TypeScript interfaces
└── ui/
    ├── components/  # ChatBubble, NarrativePanel, PartyPanel, DiceTray, etc.
    ├── hooks/       # useGameEngine, useSettings
    ├── pages/       # Home, Upload, Game, Settings
    └── styles/      # CSS
```

## Scripts

```bash
npm run dev       # Start dev server
npm run build     # Type-check and build for production
npm run lint      # Run ESLint
npm run preview   # Preview production build
```
