import { randomBytes } from 'node:crypto';
import { isValidObjectId } from 'mongoose';
import { env } from '../../config/env';
import { AppError } from '../../shared/AppError';
import { nairaToKobo } from '../../shared/money';
import type { UserRepository } from '../auth/user.repository';
import type { OrderRepository } from '../orders/order.repository';
import type { PaymentGateway } from './gateway';
import type { PaymentRepository } from './payment.repository';

type Caller = { id: string; role: string };

// MongoDB's "this value already exists" error (a unique index said no).
const isDuplicateKey = (error: unknown) => (error as { code?: number })?.code === 11000;

// HOW A REAL ONLINE PAYMENT WORKS (Paystack, Flutterwave, Stripe all do this):
//
//   1. start()          We create a payment and ask the gateway for a checkout link. The amount comes from OUR order.
//   2. the customer     pays on the GATEWAY's page. The card never touches our server.
//   3. handleWebhook()  The gateway tells us "it is done" (a signed message). The customer's browser can lie; the gateway cannot.
//      confirm()        We do NOT trust the message. We ask the gateway: what really happened, and how much?
//   4. settle()         Only then do we mark the order paid.
//
// Webhook, "verify" button and retries can all arrive together or twice, so every step is safe to repeat (idempotent).
export class PaymentService {
  constructor(
    private payments: PaymentRepository,
    private orders: OrderRepository,
    private users: UserRepository,
    private gateway: PaymentGateway,
  ) {}

  // STEP 1: the customer clicks "Pay". Returns the checkout link.
  async start(customerId: string, orderId: string) {
    // The order must be theirs and still waiting for money.
    const order = await this.orders.findOwned(orderId, customerId);
    if (!order) throw new AppError('Order not found', 404);
    if (order.status !== 'pending_payment') throw new AppError(`This order is already ${order.status}`, 409);

    // A double click (or a refresh) must NOT create a second payment: give back the one that is waiting.
    const waiting = await this.payments.findPendingForOrder(orderId);
    if (waiting) return waiting;

    const user = await this.users.findById(customerId);
    const reference = '7F-' + randomBytes(8).toString('hex');
    const amountKobo = nairaToKobo(order.total); // the amount comes from the ORDER, never from the request

    const { checkoutUrl } = await this.gateway.initialize({
      reference,
      email: user!.email,
      amountKobo,
      callbackUrl: `${env.FRONTEND_URL}/payment/callback`,
    });

    try {
      return await this.payments.create({ order: order._id, customer: customerId, provider: this.gateway.name, reference, amountKobo, checkoutUrl });
    } catch (error) {
      // Two clicks arrived together and the OTHER one saved first. The unique index stopped us: return the winner's link.
      const winner = isDuplicateKey(error) ? await this.payments.findPendingForOrder(orderId) : null;
      if (winner) return winner;
      throw error;
    }
  }

  // STEP 3a: the gateway calls us. rawBody is the exact bytes it sent (the signature is made from those bytes).
  async handleWebhook(rawBody: Buffer, signature: string | undefined) {
    if (!this.gateway.isValidWebhook(rawBody, signature)) {
      throw new AppError('Invalid signature', 401); // a stranger, or someone who changed the message
    }

    let message: { event?: string; data?: { reference?: string } };
    try {
      message = JSON.parse(rawBody.toString('utf8'));
    } catch {
      throw new AppError('Invalid JSON', 400);
    }

    // We only care about charge events. Everything else: say "OK" so the gateway does not keep retrying.
    const reference = message.data?.reference;
    if (message.event?.startsWith('charge.') && typeof reference === 'string') {
      await this.confirm(reference); // ignores references that are not ours
    }
  }

  // STEP 3b: the customer comes back to the shop; the frontend asks "did my payment go through?"
  async verifyForCustomer(customerId: string, reference: string) {
    const payment = await this.payments.findByReference(reference);
    if (!payment || String(payment.customer) !== customerId) throw new AppError('Payment not found', 404);
    return (await this.confirm(reference)) ?? payment;
  }

  // Ask the gateway what really happened and update our records. Safe to call again and again.
  private async confirm(reference: string) {
    const payment = await this.payments.findByReference(reference);
    if (!payment) return null; // not ours

    // Already handled before. If it was a success, make sure the order really is paid (it may have crashed half-way).
    if (payment.status === 'success') {
      await this.settle(payment);
      return this.payments.findByReference(reference);
    }
    if (payment.status !== 'pending') return payment;

    // Never trust the message: ask the gateway itself.
    const charge = await this.gateway.verify(reference);
    if (charge.status === 'pending') return payment; // the customer is still typing their card

    if (charge.status === 'failed') {
      return (await this.payments.markIf(reference, 'pending', { status: 'failed', note: 'The payment was not completed' })) ?? payment;
    }

    // The gateway says "success". Is it the RIGHT amount? (Money taken but the wrong amount = do not deliver, give it back.)
    if (charge.amountKobo !== payment.amountKobo || charge.currency !== payment.currency) {
      console.warn(`Payment ${reference}: expected ${payment.amountKobo} ${payment.currency}, gateway says ${charge.amountKobo} ${charge.currency}`);
      return (await this.payments.markIf(reference, 'pending', { status: 'refund_due', note: 'The amount paid does not match the order' })) ?? payment;
    }

    // Claim the payment: pending -> success. If two requests arrive together, only one claim works.
    let claimed;
    try {
      claimed = await this.payments.markIf(reference, 'pending', { status: 'success', paidAt: new Date() });
    } catch (error) {
      if (!isDuplicateKey(error)) throw error;
      // The unique index says this order already has a successful payment (the customer paid twice). Give this one back.
      return this.payments.markIf(reference, 'pending', { status: 'refund_due', note: 'The order was already paid by another payment' });
    }
    if (!claimed) return this.payments.findByReference(reference); // another request already handled it

    await this.settle(claimed);
    return this.payments.findByReference(reference);
  }

  // Mark the order paid. If the order cannot be paid any more (cancelled or expired while the customer was paying),
  // we hold the customer's money for nothing, so the payment becomes "refund_due".
  private async settle(payment: { reference: string; order: unknown }) {
    const orderId = String(payment.order);
    const changed = await this.orders.changeStatusIf(orderId, 'pending_payment', 'paid');
    if (changed) return;

    const order = await this.orders.findById(orderId);
    if (order && (order.status === 'paid' || order.status === 'delivered')) return; // already settled earlier

    await this.payments.markIf(payment.reference, 'success', { status: 'refund_due', note: `The order was ${order?.status ?? 'removed'} before the payment arrived` });
  }

  // A customer sees their own payments. An admin sees all (and can filter, for example ?status=refund_due).
  list(caller: Caller, status?: string) {
    const filter: Record<string, unknown> = caller.role === 'admin' ? {} : { customer: caller.id };
    if (status) filter.status = status;
    return this.payments.list(filter);
  }

  // Admin: pay the customer back for a refund_due payment.
  async refund(paymentId: string) {
    const payment = isValidObjectId(paymentId) ? await this.payments.findById(paymentId) : null;
    if (!payment) throw new AppError('Payment not found', 404);

    // Claim first (refund_due -> refunded), so a double click cannot refund twice...
    const claimed = await this.payments.markIf(payment.reference, 'refund_due', { status: 'refunded' });
    if (!claimed) throw new AppError('Only a payment with status refund_due can be refunded', 409);

    try {
      await this.gateway.refund(payment.reference);
    } catch (error) {
      // ...and if the gateway fails, undo the claim so the admin can try again.
      await this.payments.markIf(payment.reference, 'refunded', { status: 'refund_due' });
      throw error;
    }
    return claimed;
  }

  // Development only (fake gateway): pretend the customer pressed Pay/Cancel on the checkout page.
  async simulate(customerId: string, reference: string, outcome: 'success' | 'failed') {
    if (!this.gateway.simulateCheckout) throw new AppError('Route not found', 404);
    const payment = await this.payments.findByReference(reference);
    if (!payment || String(payment.customer) !== customerId) throw new AppError('Payment not found', 404);

    const { rawBody, signature } = this.gateway.simulateCheckout(reference, outcome);
    await this.handleWebhook(rawBody, signature); // exactly what the real gateway would trigger
    return this.payments.findByReference(reference);
  }
}
