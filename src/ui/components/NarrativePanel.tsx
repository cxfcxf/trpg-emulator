import { useRef, useEffect, useState } from 'react'
import type { ChatMessage } from '../../types'
import { ChatBubble } from './ChatBubble'

interface NarrativePanelProps {
  messages: ChatMessage[]
  waitingForHuman: boolean
  isProcessing: boolean
  humanCharacterName?: string
  avatarMap?: Record<string, string>
  onSubmit: (message: string) => void
}

export function NarrativePanel({
  messages,
  waitingForHuman,
  isProcessing,
  humanCharacterName: _humanCharacterName,
  avatarMap,
  onSubmit,
}: NarrativePanelProps) {
  const [input, setInput] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    requestAnimationFrame(() => {
      const el = scrollRef.current
      if (el) el.scrollTop = el.scrollHeight
    })
  }, [messages.length])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return
    onSubmit(input.trim())
    setInput('')
  }

  return (
    <div className="narrative-panel">
      <div className="narrative-scroll" ref={scrollRef}>
        {messages.map((msg) => (
          <ChatBubble key={msg.id} message={msg} avatar={msg.characterName ? avatarMap?.[msg.characterName] : undefined} />
        ))}
        {isProcessing && (
          <div className="processing-indicator">Thinking...</div>
        )}
      </div>

      <form
        className={`player-input ${waitingForHuman ? 'player-input-active' : ''}`}
        onSubmit={handleSubmit}
      >
        {waitingForHuman && (
          <div className="your-turn-label">YOUR TURN</div>
        )}
        <div className="input-row">
          <input
            className="player-text-input"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={waitingForHuman ? 'What do you do?' : 'Waiting...'}
            disabled={!waitingForHuman || isProcessing}
          />
          <button
            type="submit"
            className="send-btn"
            disabled={!waitingForHuman || isProcessing || !input.trim()}
          >
            Send
          </button>
        </div>
      </form>
    </div>
  )
}
