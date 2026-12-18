import { createHmac, timingSafeEqual } from 'node:crypto';

// A WEBHOOK is the gateway calling OUR server: "payment PAY-123 is done".
// Anyone on the internet can send a request to our URL, so how do we know it really came from the gateway?
// The gateway and we share a secret. It signs the message with the secret (HMAC); we repeat the maths.
// Same signature = it came from someone who knows the secret. (Analogy: a wax seal on a letter.)
export function sign(secret: string, rawBody: Buffer | string): string {
  return createHmac('sha512', secret).update(rawBody).digest('hex');
}

// Compare two signatures in "constant time", so an attacker cannot guess one letter at a time from our speed.
export function signatureMatches(expected: string, received: string | undefined): boolean {
  if (!received) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(received);
  return a.length === b.length && timingSafeEqual(a, b);
}
