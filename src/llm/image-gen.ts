const DEFAULT_IMAGE_MODEL = 'gemini-3.1-flash-image-preview'

async function callImageApi(
  apiKey: string,
  prompt: string,
  model?: string,
): Promise<string | undefined> {
  try {
    const imageModel = model || DEFAULT_IMAGE_MODEL
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${imageModel}:generateContent?key=${apiKey}`

    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{
          parts: [{ text: prompt }],
        }],
        generationConfig: {
          responseModalities: ['IMAGE', 'TEXT'],
        },
      }),
    })

    if (!res.ok) {
      console.warn(`Image generation failed (${res.status})`)
      return undefined
    }

    const data = await res.json()
    const parts = data.candidates?.[0]?.content?.parts
    if (!parts) return undefined

    const imagePart = parts.find(
      (p: { inlineData?: { mimeType: string; data: string } }) => p.inlineData,
    )
    if (!imagePart) return undefined

    const { mimeType, data: b64 } = imagePart.inlineData
    return `data:${mimeType};base64,${b64}`
  } catch (err) {
    console.warn('Image generation error:', err)
    return undefined
  }
}

export async function generateSceneImage(
  apiKey: string,
  prompt: string,
  model?: string,
): Promise<string | undefined> {
  return callImageApi(
    apiKey,
    `Generate an atmospheric, painterly illustration of this TTRPG scene: ${prompt}`,
    model,
  )
}

export async function generateCharacterAvatar(
  apiKey: string,
  name: string,
  role: string,
  personality: string | undefined,
  model?: string,
): Promise<string | undefined> {
  const traits = personality ? `, personality: ${personality}` : ''
  return callImageApi(
    apiKey,
    `Generate a fantasy character portrait for a TTRPG character: ${name}, a ${role}${traits}. Painterly style, head and shoulders, dramatic lighting, dark background. No text.`,
    model,
  )
}
