import { env } from '../../config/env';
import { AppError } from '../../shared/AppError';
import type { GatewayCharge, PaymentGateway } from './gateway';
import { sign, signatureMatches } from './webhookSignature';

// The secret our fake gateway "shares" with us. A real secret lives in .env and is never written in code.
export const FAKE_SECRET = 'fake-gateway-secret';

// A pretend gateway that behaves like Paystack, so a class can practise the REAL flow without a Paystack account:
//   start payment -> customer pays on the gateway's page -> gateway sends a signed webhook -> we double-check -> order paid.
export class FakeGateway implements PaymentGateway {
  name = 'fake' as const;

  // The gateway's own notebook: what it knows about each payment. (Lost when the server restarts, it is only a toy.)
  charges = new Map<string, GatewayCharge>();

  async initialize(input: { reference: string; amountKobo: number }) {
    this.charges.set(input.reference, { status: 'pending', amountKobo: input.amountKobo, currency: 'NGN' });
    return { checkoutUrl: `${env.PUBLIC_URL}/fake-checkout/${input.reference}` }; // not a real page: use /api/payments/dev/simulate
  }

  async verify(reference: string): Promise<GatewayCharge> {
    // A reference the gateway never heard of did not happen.
    return this.charges.get(reference) ?? { status: 'failed', amountKobo: 0, currency: 'NGN' };
  }

  isValidWebhook(rawBody: Buffer, signature: string | undefined): boolean {
    return signatureMatches(sign(FAKE_SECRET, rawBody), signature);
  }

  async refund(): Promise<void> {
    // nothing to do: no real money moved
  }

  // "The customer typed their card on the checkout page and pressed Pay (or Cancel)."
  // Returns the signed webhook message the gateway would now send to our server.
  simulateCheckout(reference: string, outcome: 'success' | 'failed') {
    const charge = this.charges.get(reference);
    if (!charge) throw new AppError('Unknown payment reference', 404);
    charge.status = outcome;
    const rawBody = Buffer.from(JSON.stringify({ event: outcome === 'success' ? 'charge.success' : 'charge.failed', data: { reference } }));
    return { rawBody, signature: sign(FAKE_SECRET, rawBody) };
  }
}
