// src/state/game-state.ts
import type { CharacterState, GameState, GameStateUpdate } from '../types'

export function createInitialGameState(
  moduleId: string,
  party: CharacterState[],
  startingLocation?: string,
): GameState {
  return {
    sessionId: crypto.randomUUID(),
    moduleId,
    currentLocation: startingLocation || 'Starting Location',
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
