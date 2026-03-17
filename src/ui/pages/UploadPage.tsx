import { useState, useCallback, useEffect } from 'react'
import type { ModuleData, Character } from '../../types'
import type { LlmProvider } from '../../llm/types'
import { ingestModule, type IngestionProgress } from '../../rag/ingestion'
import { generateParty } from '../../engine/character-setup'
import { generateCharacterAvatar } from '../../llm/image-gen'
import { SaveManager } from '../../state/persistence'
import { CharacterSelect } from '../components/CharacterSelect'

interface UploadPageProps {
  provider: LlmProvider
  embeddingBatchSize: number
  imageConfig?: { apiKey: string; model: string; enabled: boolean }
  onStart: (module: ModuleData, humanIndex: number, characters: Character[], saveName: string) => void
  onBack: () => void
}

type Stage = 'upload' | 'ingesting' | 'preparing' | 'characters' | 'naming' | 'error'

export function UploadPage({ provider, embeddingBatchSize, imageConfig, onStart, onBack }: UploadPageProps) {
  const [stage, setStage] = useState<Stage>('upload')
  const [progress, setProgress] = useState<IngestionProgress | null>(null)
  const [module, setModule] = useState<ModuleData | null>(null)
  const [characters, setCharacters] = useState<Character[]>([])
  const [humanIndex, setHumanIndex] = useState<number>(0)
  const [saveName, setSaveName] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [existingModules, setExistingModules] = useState<ModuleData[]>([])

  // Load previously ingested modules
  useEffect(() => {
    const sm = new SaveManager()
    sm.listModules().then(setExistingModules).catch(() => {})
  }, [])

  const proceedWithModule = useCallback(async (mod: ModuleData) => {
    setModule(mod)
    setStage('preparing')
    setError(null)
    try {
      let chars = mod.characters
      if (chars.length < 4) {
        const generated = await generateParty(mod.system, 4 - chars.length, provider)
        chars = [...chars, ...generated]
      }
      chars = chars.slice(0, 4)

      // Generate avatars in parallel for characters that don't have one
      if (imageConfig?.enabled && imageConfig.apiKey) {
        const avatarPromises = chars.map((c) =>
          c.avatar
            ? Promise.resolve(c.avatar)
            : generateCharacterAvatar(imageConfig.apiKey, c.name, c.role, c.personality, imageConfig.model),
        )
        const avatars = await Promise.all(avatarPromises)
        chars = chars.map((c, i) => avatars[i] ? { ...c, avatar: avatars[i] } : c)
      }

      setCharacters(chars)
      setStage('characters')
    } catch (err) {
      console.error('Failed to setup characters:', err)
      setError(err instanceof Error ? err.message : 'Failed to generate characters')
      setStage('error')
    }
  }, [provider, imageConfig])

  const handleFileSelect = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setStage('ingesting')
    setError(null)

    try {
      const buffer = await file.arrayBuffer()
      const result = await ingestModule(buffer, provider, setProgress, { embeddingBatchSize })
      await proceedWithModule(result)
    } catch (err) {
      console.error('Ingestion failed:', err)
      setError(err instanceof Error ? err.message : 'Unknown error during ingestion')
      setStage('error')
    }
  }, [provider, embeddingBatchSize, proceedWithModule])

  const handleSelect = (idx: number, chars: Character[]) => {
    setHumanIndex(idx)
    setCharacters(chars)
    setSaveName(module?.name ?? 'New Adventure')
    setStage('naming')
  }

  const handleStart = async () => {
    if (module) {
      try {
        await onStart(module, humanIndex, characters, saveName)
      } catch (err) {
        console.error('Failed to start game:', err)
        setError(err instanceof Error ? err.message : 'Failed to start game')
        setStage('error')
      }
    }
  }

  return (
    <div className="upload-page">
      <button className="back-btn" onClick={onBack}>Back</button>

      {stage === 'upload' && (
        <>
          {existingModules.length > 0 && (
            <div style={{ marginBottom: '2rem' }}>
              <h2>Previously Imported Modules</h2>
              <p className="subtitle">Pick one to skip re-importing, or upload a new PDF below.</p>
              <div className="save-list" style={{ marginTop: '1rem' }}>
                {existingModules.map((mod) => (
                  <div
                    key={mod.id}
                    className="save-card"
                    onClick={() => proceedWithModule(mod)}
                  >
                    <div className="save-name">{mod.name}</div>
                    <div className="save-info">
                      {mod.system} · {mod.totalPages} pages · {mod.chunks.length} chunks
                    </div>
                    <div className="save-date">
                      {new Date(mod.createdAt).toLocaleDateString()}
                    </div>
                    <button
                      className="save-delete"
                      onClick={(e) => {
                        e.stopPropagation()
                        const sm = new SaveManager()
                        sm.deleteModule(mod.id).then(() => {
                          setExistingModules((prev) => prev.filter((m) => m.id !== mod.id))
                        })
                      }}
                    >
                      Delete
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="upload-zone">
            <h2>Upload New Module</h2>
            <p>Select a PDF file of your TTRPG adventure module.</p>
            <input type="file" accept=".pdf" onChange={handleFileSelect} />
          </div>
        </>
      )}

      {stage === 'preparing' && (
        <div className="ingestion-progress">
          <h2>Preparing Characters...</h2>
          <div className="progress-stage">generating party & avatars</div>
          <div className="processing-indicator">Thinking...</div>
        </div>
      )}

      {stage === 'ingesting' && (
        <div className="ingestion-progress">
          <h2>Processing Module...</h2>
          <div className="progress-stage">{progress?.stage ?? 'starting...'}</div>
          <div className="progress-bar">
            <div className="progress-fill" style={{ width: `${(progress?.progress ?? 0) * 100}%` }} />
          </div>
          <p style={{ color: '#666', fontSize: '0.8rem', marginTop: '1rem' }}>
            This may take a few minutes for large PDFs. Check the browser console for details.
          </p>
        </div>
      )}

      {stage === 'error' && (
        <div className="ingestion-progress">
          <h2 style={{ color: '#e74c3c' }}>Something Went Wrong</h2>
          <p style={{ color: '#e74c3c', marginBottom: '1rem' }}>{error}</p>
          <p style={{ color: '#888', fontSize: '0.85rem' }}>
            Check that your API key is set in Settings and the provider supports embeddings.
          </p>
          <button className="primary-btn" style={{ marginTop: '1rem' }} onClick={() => setStage('upload')}>
            Try Again
          </button>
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
