// src/agents/prompts.ts
import type { GameState, CharacterState } from '../types'

export function buildDmSystemPrompt(system: string, gameState: GameState, language?: string): string {
  const langRule = language ? `\n- You MUST respond with all narration text in ${language}. JSON keys stay in English, but narration values must be in ${language}.` : ''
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
  "stateUpdates": [{"type": "updateType", ...}],
  "imagePrompt": "concise English description of the scene for image generation"
}
rollRequests, stateUpdates, and imagePrompt are optional — omit if not needed.
- Include "imagePrompt" ONLY when the visual scene meaningfully changes (new location, dramatic event, major environment shift). Write it in English as a concise, vivid scene description suitable for an illustrator. Do NOT include it every turn.${langRule}`
}

export function buildPlayerSystemPrompt(character: CharacterState, system: string, language?: string): string {
  const langRule = language ? `\n- You MUST respond in ${language}. JSON keys stay in English, but action and dialogue values must be in ${language}.` : ''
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
}${langRule}`
}
