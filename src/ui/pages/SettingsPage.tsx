import { useSettings } from '../hooks/useSettings'

interface SettingsPageProps {
  onBack: () => void
}

export function SettingsPage({ onBack }: SettingsPageProps) {
  const { settings, setSettings } = useSettings()

  return (
    <div className="settings-page">
      <button className="back-btn" onClick={onBack}>Back</button>
      <h2>Settings</h2>

      <section className="settings-section">
        <h3>Chat Provider</h3>
        <select
          value={settings.chatProvider.provider}
          onChange={(e) => setSettings({
            chatProvider: { ...settings.chatProvider, provider: e.target.value },
          })}
        >
          <option value="gemini">Gemini</option>
          <option value="openai">OpenAI</option>
          <option value="claude">Claude</option>
        </select>
        <input
          type="password"
          placeholder="API Key"
          value={settings.chatProvider.apiKey}
          onChange={(e) => setSettings({
            chatProvider: { ...settings.chatProvider, apiKey: e.target.value },
          })}
        />
        <input
          placeholder="Model (e.g. gemini-2.5-flash)"
          value={settings.chatProvider.chatModel ?? ''}
          onChange={(e) => setSettings({
            chatProvider: { ...settings.chatProvider, chatModel: e.target.value },
          })}
        />
      </section>

      <section className="settings-section">
        <h3>Embedding Provider</h3>
        <select
          value={settings.embeddingProvider.provider}
          onChange={(e) => setSettings({
            embeddingProvider: { ...settings.embeddingProvider, provider: e.target.value },
          })}
        >
          <option value="gemini">Gemini</option>
          <option value="openai">OpenAI</option>
        </select>
        <input
          type="password"
          placeholder="API Key (leave blank to reuse chat key)"
          value={settings.embeddingProvider.apiKey}
          onChange={(e) => setSettings({
            embeddingProvider: { ...settings.embeddingProvider, apiKey: e.target.value },
          })}
        />
      </section>

      <section className="settings-section">
        <h3>Image Generation</h3>
        <label style={{ fontSize: '0.85rem', color: '#aaa', display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
          <input
            type="checkbox"
            checked={settings.imageProvider.enabled}
            onChange={(e) => setSettings({
              imageProvider: { ...settings.imageProvider, enabled: e.target.checked },
            })}
            style={{ width: 'auto' }}
          />
          Enable scene image generation
        </label>
        <input
          type="password"
          placeholder="API Key (leave blank to reuse chat key)"
          value={settings.imageProvider.apiKey}
          onChange={(e) => setSettings({
            imageProvider: { ...settings.imageProvider, apiKey: e.target.value },
          })}
        />
        <input
          placeholder="Model (e.g. gemini-3.1-flash-image-preview)"
          value={settings.imageProvider.model}
          onChange={(e) => setSettings({
            imageProvider: { ...settings.imageProvider, model: e.target.value },
          })}
        />
      </section>

      <section className="settings-section">
        <h3>Language</h3>
        <select
          value={settings.language}
          onChange={(e) => setSettings({ language: e.target.value })}
        >
          <option value="中文">中文</option>
          <option value="English">English</option>
          <option value="日本語">日本語</option>
          <option value="한국어">한국어</option>
        </select>
      </section>

      <section className="settings-section">
        <h3>Ingestion</h3>
        <label style={{ fontSize: '0.85rem', color: '#aaa' }}>
          Embedding batch size (texts per API call, 1-100)
        </label>
        <input
          type="number"
          min={1}
          max={100}
          value={settings.embeddingBatchSize}
          onChange={(e) => setSettings({
            embeddingBatchSize: Math.max(1, Math.min(100, parseInt(e.target.value) || 50)),
          })}
        />
      </section>
    </div>
  )
}
