import { env } from '../../config/env';
import { AppError } from '../../shared/AppError';
import type { GatewayCharge, PaymentGateway } from './gateway';
import { sign, signatureMatches } from './webhookSignature';

// The REAL gateway. Paystack documentation: https://paystack.com/docs/api/
// Amounts are in kobo. Every request carries our SECRET key, so this code only ever runs on the server.
async function callPaystack(method: 'GET' | 'POST', path: string, body?: unknown): Promise<any> {
  const response = await fetch('https://api.paystack.co' + path, {
    method,
    headers: { authorization: `Bearer ${env.PAYSTACK_SECRET_KEY}`, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000), // never wait forever for an outside service
  }).catch(() => null);

  if (!response) throw new AppError('The payment provider is not reachable. Please try again.', 502);
  const json: any = await response.json().catch(() => null);
  if (!response.ok || !json?.status) throw new AppError(json?.message ?? 'The payment provider refused the request', 502);
  return json.data;
}

export class PaystackGateway implements PaymentGateway {
  name = 'paystack' as const;

  async initialize(input: { reference: string; email: string; amountKobo: number; callbackUrl: string }) {
    const data = await callPaystack('POST', '/transaction/initialize', {
      email: input.email,
      amount: input.amountKobo,
      currency: 'NGN',
      reference: input.reference, // OUR reference: later we can look the payment up by it
      callback_url: input.callbackUrl, // where Paystack sends the customer back to
    });
    return { checkoutUrl: String(data.authorization_url) };
  }

  async verify(reference: string): Promise<GatewayCharge> {
    const data = await callPaystack('GET', `/transaction/verify/${encodeURIComponent(reference)}`);
    // Paystack has more statuses ("abandoned", "ongoing"...). We only care about three.
    const status = data.status === 'success' ? 'success' : data.status === 'failed' || data.status === 'reversed' ? 'failed' : 'pending';
    return { status, amountKobo: Number(data.amount), currency: String(data.currency) };
  }

  isValidWebhook(rawBody: Buffer, signature: string | undefined): boolean {
    return signatureMatches(sign(env.PAYSTACK_SECRET_KEY, rawBody), signature); // Paystack signs with HMAC-SHA512
  }

  async refund(reference: string): Promise<void> {
    await callPaystack('POST', '/refund', { transaction: reference });
  }
}
