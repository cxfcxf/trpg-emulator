import { useState } from 'react'
import { roll } from '../../dice'
import type { RollResult } from '../../types'

const QUICK_DICE = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100']

interface DiceTrayProps {
  recentRolls: RollResult[]
  onRoll?: (result: RollResult) => void
}

export function DiceTray({ recentRolls, onRoll }: DiceTrayProps) {
  const [expression, setExpression] = useState('')

  const handleRoll = (expr: string) => {
    try {
      const result = roll(expr)
      onRoll?.(result)
    } catch {
      // invalid expression, ignore
    }
  }

  return (
    <div className="dice-tray">
      <div className="dice-tray-label">Dice Tray</div>
      <div className="dice-quick-buttons">
        {QUICK_DICE.map((d) => (
          <button key={d} className={`dice-btn ${d === 'd20' ? 'dice-btn-primary' : ''}`} onClick={() => handleRoll(d)}>
            {d}
          </button>
        ))}
      </div>
      <form
        className="dice-input-form"
        onSubmit={(e) => { e.preventDefault(); if (expression) { handleRoll(expression); setExpression('') } }}
      >
        <input
          className="dice-input"
          value={expression}
          onChange={(e) => setExpression(e.target.value)}
          placeholder="2d6+3, d20, 4d6dl1..."
        />
      </form>
      {recentRolls.length > 0 && (
        <div className="dice-recent">
          <div className="dice-recent-label">Recent:</div>
          {recentRolls.slice(-3).map((r, i) => (
            <div key={i} className="dice-recent-item">
              {r.expression}: <strong>{r.total}</strong>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
