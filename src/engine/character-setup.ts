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
