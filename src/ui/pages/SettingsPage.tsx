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
    </div>
  )
}
