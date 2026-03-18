import { useRef, useEffect, useState, useCallback } from 'react'
import type { ChatMessage } from '../../types'
import { ChatBubble } from './ChatBubble'

interface NarrativePanelProps {
  messages: ChatMessage[]
  waitingForHuman: boolean
  isProcessing: boolean
  humanCharacterName?: string
  avatarMap?: Record<string, string>
  fontSize?: number
  onSubmit: (message: string) => void
}

export function NarrativePanel({
  messages,
  waitingForHuman,
  isProcessing,
  humanCharacterName: _humanCharacterName,
  avatarMap,
  fontSize,
  onSubmit,
}: NarrativePanelProps) {
  const [input, setInput] = useState('')
  const scrollRef = useRef<HTMLDivElement>(null)
  const [isAtBottom, setIsAtBottom] = useState(true)

  const scrollToBottom = useCallback(() => {
    const el = scrollRef.current
    if (el) el.scrollTop = el.scrollHeight
    setIsAtBottom(true)
  }, [])

  // Auto-scroll only if user is at (or near) the bottom
  useEffect(() => {
    if (isAtBottom) {
      requestAnimationFrame(scrollToBottom)
    }
  }, [messages.length, isAtBottom, scrollToBottom])

  // Track scroll position
  const handleScroll = useCallback(() => {
    const el = scrollRef.current
    if (!el) return
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 60
    setIsAtBottom(atBottom)
  }, [])

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim()) return
    onSubmit(input.trim())
    setInput('')
  }

  return (
    <div className="narrative-panel">
      <div className="narrative-scroll" ref={scrollRef} onScroll={handleScroll} style={fontSize ? { fontSize: `${fontSize}px` } : undefined}>
        {messages.map((msg) => (
          <ChatBubble key={msg.id} message={msg} avatar={msg.characterName ? avatarMap?.[msg.characterName] : undefined} />
        ))}
        {isProcessing && (
          <div className="processing-indicator">Thinking...</div>
        )}
      </div>

      {!isAtBottom && (
        <button className="jump-to-latest" onClick={scrollToBottom}>
          New messages
        </button>
      )}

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
