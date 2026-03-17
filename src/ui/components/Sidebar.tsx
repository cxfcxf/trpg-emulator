import type { GameState, RollResult } from '../../types'
import { PartyPanel } from './PartyPanel'
import { DiceTray } from './DiceTray'

interface SidebarProps {
  gameState: GameState
  recentRolls: RollResult[]
  onRoll?: (result: RollResult) => void
  onIntervene?: (characterId: string) => void
}

export function Sidebar({ gameState, recentRolls, onRoll, onIntervene }: SidebarProps) {
  return (
    <div className="sidebar">
      <PartyPanel party={gameState.party} onIntervene={onIntervene} />

      <div className="location-panel">
        <div className="panel-label">Location</div>
        <div className="location-name">{gameState.currentLocation}</div>
      </div>

      <DiceTray recentRolls={recentRolls} onRoll={onRoll} />

      <button className="intervene-btn" onClick={() => onIntervene?.('')}>
        Intervene
        <span className="intervene-subtitle">Take control of an AI player</span>
      </button>
    </div>
  )
}
