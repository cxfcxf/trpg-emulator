import { useState } from 'react'
import type { CharacterState } from '../../types'

const PLAYER_COLORS = ['#3498db', '#9b59b6', '#2ecc71', '#f1c40f']

interface PartyPanelProps {
  party: CharacterState[]
  onIntervene?: (characterId: string) => void
}

export function PartyPanel({ party, onIntervene }: PartyPanelProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null)

  return (
    <div className="party-panel">
      <div className="panel-label">Party</div>
      {party.map((char, i) => {
        const isExpanded = expandedId === char.id
        const color = PLAYER_COLORS[i % PLAYER_COLORS.length]
        return (
          <div
            key={char.id}
            className={`party-card ${char.isHuman ? 'party-card-human' : ''}`}
            style={{ borderColor: color }}
            onClick={() => setExpandedId(isExpanded ? null : char.id)}
          >
            <div className="party-card-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                {char.avatar && (
                  <img className="party-card-avatar" src={char.avatar} alt="" />
                )}
                <strong style={{ color }}>
                  {char.isHuman ? `You (${char.name})` : char.name}
                </strong>
              </div>
              <span className={`party-hp ${char.hp < char.maxHp / 2 ? 'party-hp-low' : ''}`}>
                {char.hp}/{char.maxHp} HP
              </span>
            </div>
            <div className="party-card-info">
              {char.role} · AC {char.ac}
            </div>

            {isExpanded && (
              <div className="party-card-expanded">
                {char.stats.str !== undefined && (
                  <div className="party-card-stats-grid">
                    <div className="stat-cell"><span className="stat-label">STR</span><span className="stat-value">{char.stats.str}</span></div>
                    <div className="stat-cell"><span className="stat-label">DEX</span><span className="stat-value">{char.stats.dex}</span></div>
                    <div className="stat-cell"><span className="stat-label">CON</span><span className="stat-value">{char.stats.con}</span></div>
                    <div className="stat-cell"><span className="stat-label">INT</span><span className="stat-value">{char.stats.int}</span></div>
                    <div className="stat-cell"><span className="stat-label">WIS</span><span className="stat-value">{char.stats.wis}</span></div>
                    <div className="stat-cell"><span className="stat-label">CHA</span><span className="stat-value">{char.stats.cha}</span></div>
                  </div>
                )}
                {char.stats.speed !== undefined && (
                  <div className="party-card-detail">Speed: {char.stats.speed} ft</div>
                )}
                {char.conditions.length > 0 && (
                  <div className="party-card-detail" style={{ color: '#e74c3c' }}>
                    Conditions: {char.conditions.join(', ')}
                  </div>
                )}
                {char.inventory.length > 0 && (
                  <div className="party-card-detail">
                    Inventory: {char.inventory.join(', ')}
                  </div>
                )}
                <div className="party-card-detail" style={{ fontStyle: 'italic', color: '#888' }}>
                  {char.backstory}
                </div>
                {char.personality && (
                  <div className="party-card-detail" style={{ color: '#f1c40f' }}>
                    {char.personality}
                  </div>
                )}
                {!char.isHuman && (
                  <button
                    className="intervene-small-btn"
                    onClick={(e) => { e.stopPropagation(); onIntervene?.(char.id) }}
                  >
                    Intervene
                  </button>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
