// src/state/persistence.ts
import { openDB, type IDBPDatabase } from 'idb'
import type { SaveSlot, GameState, ChatMessage, Character, ModuleData } from '../types'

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

  async listModules(): Promise<ModuleData[]> {
    const db = await getDb()
    return db.getAll('modules')
  }

  async deleteModule(id: string): Promise<void> {
    const db = await getDb()
    await db.delete('modules', id)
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
