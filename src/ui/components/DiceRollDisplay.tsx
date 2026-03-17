import type { ChatMessage } from '../../types'

export function DiceRollDisplay({ message }: { message: ChatMessage }) {
  const { rollResult } = message
  if (!rollResult) return null

  return (
    <div className="dice-roll-display">
      <span className="dice-label">{message.content}</span>
      <span className="dice-total">{rollResult.total}</span>
      <span className="dice-breakdown">
        ({rollResult.expression}: [{rollResult.kept.join(', ')}]
        {rollResult.modifier !== 0 && ` ${rollResult.modifier > 0 ? '+' : ''}${rollResult.modifier}`})
      </span>
    </div>
  )
}
