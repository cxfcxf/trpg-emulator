import { useState, useEffect } from 'react'
import { SaveManager } from '../../state/persistence'
import { SaveList } from '../components/SaveList'
import type { SaveSlot } from '../../types'

interface HomePageProps {
  onNewAdventure: () => void
  onLoadSave: (save: SaveSlot) => void
  onSettings: () => void
}

export function HomePage({ onNewAdventure, onLoadSave, onSettings }: HomePageProps) {
  const [saves, setSaves] = useState<SaveSlot[]>([])
  const saveManager = new SaveManager()

  useEffect(() => {
    saveManager.list().then(setSaves)
  }, [])

  const handleDelete = async (id: string) => {
    await saveManager.delete(id)
    setSaves(saves.filter((s) => s.id !== id))
  }

  return (
    <div className="home-page">
      <h1>TRPG Emulator</h1>
      <div className="home-actions">
        <button className="primary-btn" onClick={onNewAdventure}>New Adventure</button>
        <button className="secondary-btn" onClick={onSettings}>Settings</button>
      </div>
      <SaveList saves={saves} onLoad={onLoadSave} onDelete={handleDelete} />
    </div>
  )
}
