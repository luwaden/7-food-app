import { ZodError, type ZodType } from 'zod';
import { AppError } from '../../shared/AppError';
import type { AiProvider, AiRequest } from './ai.provider';

type Ask = Omit<AiRequest, 'json'>;

// The AiClient is the "dispatcher". It holds the providers in order of preference and does three jobs:
//  1. ROUTE   : skip providers that cannot do the job (Groq cannot read photos here) or have no key.
//  2. FALL BACK: if one provider is down, slow, or gives nonsense, quietly try the next one.
//  3. DISTRUST : an AI answer is untrusted input, exactly like a request body. We check its shape with zod.
export class AiClient {
  constructor(private providers: AiProvider[]) {}

  // A plain-text answer.
  text(request: Ask): Promise<string> {
    return this.run({ ...request, json: false }, (answer) => {
      if (!answer) throw new Error('empty answer');
      return answer;
    });
  }

  // A JSON answer that must match `schema`, otherwise it counts as a failure.
  json<T>(schema: ZodType<T>, request: Ask): Promise<T> {
    return this.run({ ...request, json: true }, (answer) => {
      // Some models wrap JSON in ```json fences even when told not to. Remove them.
      const clean = answer.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
      return schema.parse(JSON.parse(clean)); // throws if it is not JSON or has the wrong shape
    });
  }

  private async run<T>(request: AiRequest, accept: (answer: string) => T): Promise<T> {
    const candidates = this.providers.filter((provider) => provider.enabled && (!request.image || provider.supportsImages));
    if (candidates.length === 0) {
      throw new AppError(request.image ? 'Photo analysis needs a GEMINI_API_KEY in .env' : 'No AI provider is configured', 503);
    }

    for (const provider of candidates) {
      try {
        return accept(await provider.generate(request));
      } catch (error) {
        // Log a SHORT reason, then try the next provider.
        const reason = error instanceof ZodError ? 'the answer had the wrong shape' : (error as Error).message;
        console.warn(`AI provider "${provider.name}" failed: ${reason}`);
      }
    }
    throw new AppError('The AI service is not available right now', 502); // never leak the vendor's error to the customer
  }
}
