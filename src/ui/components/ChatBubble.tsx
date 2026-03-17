import type { ChatMessage } from '../../types'
import { DiceRollDisplay } from './DiceRollDisplay'

const ROLE_COLORS: Record<string, string> = {
  dm: '#e74c3c',
  player: '#3498db',
  human: '#2ecc71',
  system: '#888',
}

export function ChatBubble({ message }: { message: ChatMessage }) {
  const color = ROLE_COLORS[message.role] ?? '#888'

  if (message.rollResult) {
    return <DiceRollDisplay message={message} />
  }

  return (
    <div
      className="chat-bubble"
      style={{ borderLeftColor: color }}
    >
      {message.sceneImage && (
        <img
          className="scene-image"
          src={message.sceneImage}
          alt="Scene illustration"
        />
      )}
      <div className="chat-sender" style={{ color }}>
        {message.characterName ?? message.role.toUpperCase()}
      </div>
      <div className="chat-content">{message.content}</div>
    </div>
  )
}
