import { env } from '../../config/env';
import { FakeGateway } from './fake.gateway';
import { PaystackGateway } from './paystack.gateway';

// What the gateway says about one payment. Always asked from the gateway itself, never copied from a message.
export type GatewayCharge = {
  status: 'success' | 'failed' | 'pending';
  amountKobo: number;
  currency: string;
};

// A payment gateway (Paystack, Flutterwave, Stripe...) is a company that touches the card for us.
// This is the SHAPE every gateway must have. Our PaymentService only knows this shape,
// so Paystack and our free fake one are interchangeable (like two brands of phone charger with the same plug).
export interface PaymentGateway {
  name: 'paystack' | 'fake';
  // Start a payment. The customer will be sent to checkoutUrl to pay (the gateway's page, not ours).
  initialize(input: { reference: string; email: string; amountKobo: number; callbackUrl: string }): Promise<{ checkoutUrl: string }>;
  // Ask the gateway directly: what really happened to this payment?
  verify(reference: string): Promise<GatewayCharge>;
  // Is this webhook really from the gateway? (signature check)
  isValidWebhook(rawBody: Buffer, signature: string | undefined): boolean;
  // Give the money back.
  refund(reference: string): Promise<void>;
  // Only the fake gateway has this: "the customer pressed Pay on the checkout page".
  simulateCheckout?(reference: string, outcome: 'success' | 'failed'): { rawBody: Buffer; signature: string };
}

// No Paystack key in .env? Use the free fake gateway, so the class works offline.
export const paymentGateway: PaymentGateway = env.PAYSTACK_SECRET_KEY ? new PaystackGateway() : new FakeGateway();
