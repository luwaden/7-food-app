import { env } from '../../config/env';
import { postJson, type AiProvider, type AiRequest } from './ai.provider';

// GEMINI (Google): reads text AND pictures. We use it for photos.
// Docs: https://ai.google.dev/gemini-api/docs
export class GeminiProvider implements AiProvider {
  name = 'gemini';
  supportsImages = true;

  get enabled() {
    return env.GEMINI_API_KEY !== '';
  }

  async generate(request: AiRequest): Promise<string> {
    // One "message" can hold several parts: the photo first (as base64 text), then the question.
    const parts: unknown[] = [];
    if (request.image) parts.push({ inline_data: { mime_type: request.image.mimeType, data: request.image.base64 } });
    parts.push({ text: request.prompt });

    const data = await postJson(
      `https://generativelanguage.googleapis.com/v1beta/models/${env.GEMINI_MODEL}:generateContent`,
      { 'x-goog-api-key': env.GEMINI_API_KEY },
      {
        systemInstruction: { parts: [{ text: request.system }] },
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 2048, // limits the cost (thinking tokens count too)
          ...(request.json ? { responseMimeType: 'application/json' } : {}), // JSON mode
        },
      },
    );

    const answerParts: { text?: string }[] = data.candidates?.[0]?.content?.parts ?? [];
    return answerParts.map((part) => part.text ?? '').join('').trim();
  }
}
