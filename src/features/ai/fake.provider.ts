import { env } from '../../config/env';
import type { AiProvider, AiRequest } from './ai.provider';

// The free FAKE AI. It is only switched on when there is NO real key, so the class works offline and costs nothing.
// It does not think: the service already prepared a simple, rule-based answer (offlineAnswer) and we return that.
export class FakeProvider implements AiProvider {
  name = 'fake';
  supportsImages = true;

  get enabled() {
    return env.GROQ_API_KEY === '' && env.GEMINI_API_KEY === '';
  }

  async generate(request: AiRequest): Promise<string> {
    return request.offlineAnswer;
  }
}
