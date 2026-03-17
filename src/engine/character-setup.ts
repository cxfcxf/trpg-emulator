import type { Character, CharacterState } from '../types'
import type { LlmProvider } from '../llm/types'

export function characterToState(
  character: Character,
  isHuman: boolean,
): CharacterState {
  const stats = character.stats ?? {}
  return {
    ...character,
    stats,
    id: crypto.randomUUID(),
    hp: stats.hp ?? 10,
    maxHp: stats.hp ?? 10,
    ac: stats.ac ?? 10,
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
  const prompt = `Generate ${count} player characters for a ${system} adventure.

For D&D 5e / Pathfinder, each character MUST include:
- name: a fitting fantasy name based on their race
- role: "Race Class (Level N)" e.g. "Half-Elf Warlock (Level 3)"
- stats: {"hp": N, "ac": N, "str": N, "dex": N, "con": N, "int": N, "wis": N, "cha": N, "speed": N, "proficiencyBonus": N, "initiative": N}
  - HP should be appropriate for their class and level (e.g. wizard ~18 at level 3, barbarian ~35)
  - AC should reflect their armor: wizard 12-13, rogue 14-15, fighter 16-18, barbarian 13+CON mod (unarmored)
  - Ability scores should reflect their class (fighter=high STR/CON, wizard=high INT, rogue=high DEX) and racial bonuses
  - Initiative = DEX modifier, speed = racial default (25-35)
- backstory: 2-3 sentences including their origin, motivation, and a character-defining moment
- personality: a short phrase like "stoic protector", "mischievous trickster", "zealous healer"

For other systems, adapt stats to what's appropriate (e.g. Call of Cthulhu uses STR/CON/SIZ/DEX/APP/INT/POW/EDU).

Make them diverse in race, class, and personality. No two characters should share a class.

Return JSON: {"characters": [{"name": "...", "role": "...", "stats": {...}, "backstory": "...", "personality": "..."}]}`

  const response = await provider.chat(
    [{ role: 'user', content: prompt }],
    { jsonMode: true, temperature: 0.8 },
  )

  const parsed = JSON.parse(response)
  return parsed.characters
}
