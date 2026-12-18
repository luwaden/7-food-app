import { env } from '../../config/env';
import { postJson, type AiProvider, type AiRequest } from './ai.provider';

// GROQ: very fast and cheap for TEXT. Its API copies the "OpenAI chat" format, which many companies also use.
// Docs: https://console.groq.com/docs
export class GroqProvider implements AiProvider {
  name = 'groq';
  supportsImages = false;

  get enabled() {
    return env.GROQ_API_KEY !== '';
  }

  async generate(request: AiRequest): Promise<string> {
    const data = await postJson(
      'https://api.groq.com/openai/v1/chat/completions',
      { authorization: `Bearer ${env.GROQ_API_KEY}` },
      {
        model: env.GROQ_MODEL,
        messages: [
          { role: 'system', content: request.system },
          { role: 'user', content: request.prompt },
        ],
        temperature: 0.4, // low = steady answers, high = creative answers
        // A hard limit on the answer length also limits the cost.
        // (Some models "think" first and the thinking counts too, so do not make this number tiny.)
        max_completion_tokens: 1500,
        ...(request.json ? { response_format: { type: 'json_object' } } : {}), // JSON mode
      },
    );
    return String(data.choices?.[0]?.message?.content ?? '').trim();
  }
}
