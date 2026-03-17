import type { ChatMessage } from '../../types'
import { DiceRollDisplay } from './DiceRollDisplay'

const ROLE_COLORS: Record<string, string> = {
  dm: '#e74c3c',
  player: '#3498db',
  human: '#2ecc71',
  system: '#888',
}

interface ChatBubbleProps {
  message: ChatMessage
  avatar?: string
}

export function ChatBubble({ message, avatar }: ChatBubbleProps) {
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
      <div className="chat-bubble-body">
        {avatar && (
          <div className="chat-avatar-col">
            <img className="chat-avatar" src={avatar} alt="" />
            <div className="chat-avatar-name" style={{ color }}>
              {message.characterName ?? message.role.toUpperCase()}
            </div>
          </div>
        )}
        <div className="chat-text-col">
          {!avatar && (
            <div className="chat-sender" style={{ color }}>
              {message.characterName ?? message.role.toUpperCase()}
            </div>
          )}
          <div className="chat-content">{message.content}</div>
        </div>
      </div>
    </div>
  )
}
