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
  const prompt = `Generate ${count} Level 1 player characters for a ${system} adventure.
These characters form an adventuring party — they should complement each other with a balanced team composition.

For D&D 5e, the party MUST have good role coverage. A balanced 4-person party should include:
- A frontline melee (Fighter, Paladin, or Barbarian)
- A healer/support (Cleric or Druid)
- A ranged damage/utility (Wizard, Sorcerer, or Warlock)
- A skill monkey/scout (Rogue, Ranger, or Bard)

Each character MUST include:
- name: a fitting fantasy name based on their race
- role: "Race Class" e.g. "Half-Elf Warlock", "Dwarf Cleric" (all Level 1)
- stats: {"hp": N, "ac": N, "str": N, "dex": N, "con": N, "int": N, "wis": N, "cha": N, "speed": N, "proficiencyBonus": 2, "initiative": N}
  - ALL characters are Level 1. Use standard array (15, 14, 13, 12, 10, 8) assigned to fit their class, plus racial bonuses.
  - HP = class hit die max + CON modifier (e.g. Fighter: 10+CON mod, Wizard: 6+CON mod, Cleric: 8+CON mod, Rogue: 8+CON mod)
  - AC should reflect starting armor: wizard 10+DEX (no armor), rogue 11+DEX (leather), fighter 16 (chain mail), cleric 16 (chain mail+shield) or 14 (scale mail)
  - Proficiency bonus = 2 (Level 1 for all)
  - Initiative = DEX modifier
  - Speed = racial default (Dwarf 25, Elf/Human/Half-Elf/Halfling 30, etc.)
- backstory: 2-3 sentences including their origin, motivation, and why they joined this party
- personality: a short phrase like "stoic protector", "mischievous trickster", "zealous healer"

For other systems, adapt stats and level to what's appropriate for starting characters.

No two characters should share a class or race.

Return JSON: {"characters": [{"name": "...", "role": "...", "stats": {...}, "backstory": "...", "personality": "..."}]}`

  const response = await provider.chat(
    [{ role: 'user', content: prompt }],
    { jsonMode: true, temperature: 0.8 },
  )

  const parsed = JSON.parse(response)
  return parsed.characters
}
