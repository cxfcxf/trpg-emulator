import { useState, useCallback } from 'react'
import type { ModuleData, Character } from '../../types'
import type { LlmProvider } from '../../llm/types'
import { ingestModule, type IngestionProgress } from '../../rag/ingestion'
import { generateParty } from '../../engine/character-setup'
import { CharacterSelect } from '../components/CharacterSelect'

interface UploadPageProps {
  provider: LlmProvider
  onStart: (module: ModuleData, humanIndex: number, characters: Character[], saveName: string) => void
  onBack: () => void
}

type Stage = 'upload' | 'ingesting' | 'characters' | 'naming'

export function UploadPage({ provider, onStart, onBack }: UploadPageProps) {
  const [stage, setStage] = useState<Stage>('upload')
  const [progress, setProgress] = useState<IngestionProgress | null>(null)
  const [module, setModule] = useState<ModuleData | null>(null)
  const [characters, setCharacters] = useState<Character[]>([])
  const [humanIndex, setHumanIndex] = useState<number>(0)
  const [saveName, setSaveName] = useState('')

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setStage('ingesting')
    const buffer = await file.arrayBuffer()
    const result = await ingestModule(buffer, provider, setProgress)
    setModule(result)

    let chars = result.characters
    if (chars.length < 4) {
      const generated = await generateParty(result.system, 4 - chars.length, provider)
      chars = [...chars, ...generated]
    }
    // Trim to 4
    chars = chars.slice(0, 4)
    setCharacters(chars)
    setStage('characters')
  }, [provider])

  const handleSelect = (idx: number, chars: Character[]) => {
    setHumanIndex(idx)
    setCharacters(chars)
    setSaveName(module?.name ?? 'New Adventure')
    setStage('naming')
  }

  const handleStart = () => {
    if (module) {
      onStart(module, humanIndex, characters, saveName)
    }
  }

  return (
    <div className="upload-page">
      <button className="back-btn" onClick={onBack}>Back</button>

      {stage === 'upload' && (
        <div className="upload-zone">
          <h2>Upload Adventure Module</h2>
          <p>Select a PDF file of your TTRPG adventure module.</p>
          <input type="file" accept=".pdf" onChange={handleFileSelect} />
        </div>
      )}

      {stage === 'ingesting' && progress && (
        <div className="ingestion-progress">
          <h2>Processing Module...</h2>
          <div className="progress-stage">{progress.stage}</div>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${progress.progress * 100}%` }} />
          </div>
        </div>
      )}

      {stage === 'characters' && (
        <CharacterSelect characters={characters} onSelect={handleSelect} />
      )}

      {stage === 'naming' && (
        <div className="naming-section">
          <h2>Name Your Adventure</h2>
          <input
            className="name-input"
            value={saveName}
            onChange={(e) => setSaveName(e.target.value)}
            placeholder="Adventure name..."
          />
          <button className="start-btn" onClick={handleStart} disabled={!saveName.trim()}>
            Begin!
          </button>
        </div>
      )}
    </div>
  )
}
