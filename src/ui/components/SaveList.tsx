import type { SaveSlot } from '../../types'

interface SaveListProps {
  saves: SaveSlot[]
  onLoad: (save: SaveSlot) => void
  onDelete: (id: string) => void
}

export function SaveList({ saves, onLoad, onDelete }: SaveListProps) {
  if (saves.length === 0) {
    return <p className="empty-state">No saved adventures yet. Start a new one!</p>
  }

  return (
    <div className="save-list">
      {saves
        .sort((a, b) => b.lastPlayed - a.lastPlayed)
        .map((save) => (
          <div key={save.id} className="save-card" onClick={() => onLoad(save)}>
            <div className="save-name">{save.name}</div>
            <div className="save-info">
              Turn {save.gameState.turn} · {save.gameState.currentLocation}
            </div>
            <div className="save-date">
              {new Date(save.lastPlayed).toLocaleDateString()}
            </div>
            <button
              className="save-delete"
              onClick={(e) => { e.stopPropagation(); onDelete(save.id) }}
            >
              Delete
            </button>
          </div>
        ))}
    </div>
  )
}
