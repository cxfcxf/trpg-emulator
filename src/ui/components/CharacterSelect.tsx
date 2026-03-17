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
            {char.avatar && (
              <img className="character-card-avatar" src={char.avatar} alt={char.name} />
            )}
            <h3>{char.name}</h3>
            <div className="character-role">{char.role}</div>
            {char.stats && char.stats.str !== undefined && (
              <div className="character-stats-line">
                HP {char.stats.hp} · AC {char.stats.ac} · STR {char.stats.str} · DEX {char.stats.dex} · CON {char.stats.con} · INT {char.stats.int} · WIS {char.stats.wis} · CHA {char.stats.cha}
              </div>
            )}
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
