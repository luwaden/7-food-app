// An AI "provider" is a company that runs a model for us (Groq, Google Gemini...).
// Every provider gets the same request and gives back plain text, so we can swap or combine them.

export type AiImage = { mimeType: string; base64: string };

export type AiRequest = {
  system: string; // the RULES for the AI. We write this. (The boss's instructions.)
  prompt: string; // the QUESTION. Anything a user typed goes inside tags here, as data.
  json: boolean; // true = the answer must be JSON, because our code (not a human) will read it
  image?: AiImage; // a photo to look at (only some providers can)
  offlineAnswer: string; // what the free FAKE provider says when no API key is set
};

export interface AiProvider {
  name: string;
  enabled: boolean; // is there an API key for it?
  supportsImages: boolean;
  generate(request: AiRequest): Promise<string>;
}

// One small helper both real providers use: POST some JSON, wait at most 20 seconds, expect a 200.
export async function postJson(url: string, headers: Record<string, string>, body: unknown): Promise<any> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000), // never wait forever for an outside service
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`); // the status only: never echo a vendor's error text to users
  return response.json();
}
