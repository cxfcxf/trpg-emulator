import type { CharacterState } from '../../types'

const PLAYER_COLORS = ['#3498db', '#9b59b6', '#2ecc71', '#f1c40f']

interface PartyPanelProps {
  party: CharacterState[]
  onIntervene?: (characterId: string) => void
}

export function PartyPanel({ party, onIntervene }: PartyPanelProps) {
  return (
    <div className="party-panel">
      <div className="panel-label">Party</div>
      {party.map((char, i) => (
        <div
          key={char.id}
          className={`party-card ${char.isHuman ? 'party-card-human' : ''}`}
          style={{ borderColor: PLAYER_COLORS[i % PLAYER_COLORS.length] }}
          onClick={() => !char.isHuman && onIntervene?.(char.id)}
        >
          <div className="party-card-header">
            <strong style={{ color: PLAYER_COLORS[i % PLAYER_COLORS.length] }}>
              {char.isHuman ? `You (${char.name})` : char.name}
            </strong>
            <span className={`party-hp ${char.hp < char.maxHp / 2 ? 'party-hp-low' : ''}`}>
              {char.hp}/{char.maxHp} HP
            </span>
          </div>
          <div className="party-card-info">
            {char.role} · AC {char.ac}
          </div>
          {(char.stats.str !== undefined) && (
            <div className="party-card-stats">
              STR {char.stats.str} · DEX {char.stats.dex} · CON {char.stats.con} · INT {char.stats.int} · WIS {char.stats.wis} · CHA {char.stats.cha}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
