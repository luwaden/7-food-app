import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { app } from '../src/app';
import { env } from '../src/config/env';
import { Order } from '../src/features/orders/order.model';
import { orderService } from '../src/features/orders/order.routes';
import { Product } from '../src/features/catalogue/product.model';
import { FAKE_SECRET, FakeGateway } from '../src/features/payments/fake.gateway';
import { paymentGateway } from '../src/features/payments/gateway';
import { PaystackGateway } from '../src/features/payments/paystack.gateway';
import { Payment } from '../src/features/payments/payment.model';
import { sign } from '../src/features/payments/webhookSignature';
import { auth, endWorld, makeOrder, makeWorld } from './helpers';

// These tests play both sides: the customer AND the payment gateway (the fake one).
let world: Awaited<ReturnType<typeof makeWorld>>;
const gateway = paymentGateway as FakeGateway;

beforeAll(async () => {
  world = await makeWorld();
});
afterAll(endWorld);

const start = (token: string, orderId: string) => request(app).post('/api/payments').set(auth(token)).send({ orderId });
const simulate = (token: string, reference: string, outcome: 'success' | 'failed') =>
  request(app).post('/api/payments/dev/simulate').set(auth(token)).send({ reference, outcome });
const getOrder = async (id: string) => (await request(app).get(`/api/orders/${id}`).set(auth(world.customerToken))).body.data;

// A webhook message exactly as a gateway would send it: raw JSON text + a signature header.
const webhook = (body: object, secret = FAKE_SECRET) => {
  const raw = JSON.stringify(body);
  return request(app).post('/api/payments/webhook').set('content-type', 'application/json').set('x-paystack-signature', sign(secret, raw)).send(raw);
};

describe('starting a payment', () => {
  it('creates a pending payment; the amount comes from the order, in kobo', async () => {
    const { orderId } = await makeOrder(world, world.customerToken, 2500, 2);
    const res = await request(app).post('/api/payments').set(auth(world.customerToken)).send({ orderId, amountKobo: 1, amount: 1 }).expect(201); // a fake amount is ignored
    expect(res.body.data.status).toBe('pending');
    expect(res.body.data.amountKobo).toBe(500000);
    expect(res.body.data.checkoutUrl).toContain(res.body.data.reference);
  });

  it('a double click gets the SAME payment link, never two', async () => {
    const { orderId } = await makeOrder(world, world.customerToken);
    const [a, b] = await Promise.all([start(world.customerToken, orderId), start(world.customerToken, orderId)]);
    expect([a.status, b.status]).toEqual([201, 201]);
    expect(a.body.data.reference).toBe(b.body.data.reference);
    expect(await Payment.countDocuments({ order: orderId, status: 'pending' })).toBe(1);
  });

  it("nobody can pay for someone else's order, or for an order that is not waiting", async () => {
    const { orderId } = await makeOrder(world, world.customerToken);
    await start(world.otherToken, orderId).expect(404);
    await request(app).patch(`/api/orders/${orderId}/cancel`).set(auth(world.customerToken)).expect(200);
    await start(world.customerToken, orderId).expect(409);
  });

  it('only a customer can pay', async () => {
    const { orderId } = await makeOrder(world, world.customerToken);
    await start(world.sellerToken, orderId).expect(403);
    await request(app).post('/api/payments').send({ orderId }).expect(401);
  });
});

describe('the customer pays on the gateway page', () => {
  it('a failed payment keeps the order unpaid, and the customer can try again with a new link', async () => {
    const { orderId } = await makeOrder(world, world.customerToken);
    const first = (await start(world.customerToken, orderId)).body.data;
    const res = await simulate(world.customerToken, first.reference, 'failed').expect(200);
    expect(res.body.data.status).toBe('failed');
    expect((await getOrder(orderId)).status).toBe('pending_payment');

    const second = (await start(world.customerToken, orderId).expect(201)).body.data;
    expect(second.reference).not.toBe(first.reference);
  });

  it('a successful payment marks the order paid; repeating messages changes nothing', async () => {
    const { orderId } = await makeOrder(world, world.customerToken);
    const { reference } = (await start(world.customerToken, orderId)).body.data;
    await simulate(world.customerToken, reference, 'success').expect(200);
    expect((await getOrder(orderId)).status).toBe('paid');

    // The gateway often sends the same webhook twice, and the customer's browser also calls "verify".
    await webhook({ event: 'charge.success', data: { reference } }).expect(200);
    await request(app).get(`/api/payments/verify/${reference}`).set(auth(world.customerToken)).expect(200);
    expect(await Payment.countDocuments({ order: orderId, status: 'success' })).toBe(1);
  });

  it('the webhook and the verify button arriving together still pay only once', async () => {
    const { orderId } = await makeOrder(world, world.customerToken);
    const { reference } = (await start(world.customerToken, orderId)).body.data;
    gateway.charges.get(reference)!.status = 'success'; // the customer paid at the gateway
    const results = await Promise.all([
      webhook({ event: 'charge.success', data: { reference } }),
      request(app).get(`/api/payments/verify/${reference}`).set(auth(world.customerToken)),
      request(app).get(`/api/payments/verify/${reference}`).set(auth(world.customerToken)),
    ]);
    expect(results.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(await Payment.countDocuments({ order: orderId, status: 'success' })).toBe(1);
    expect((await getOrder(orderId)).status).toBe('paid');
  });

  it("a customer cannot verify someone else's payment", async () => {
    const { orderId } = await makeOrder(world, world.customerToken);
    const { reference } = (await start(world.customerToken, orderId)).body.data;
    await request(app).get(`/api/payments/verify/${reference}`).set(auth(world.otherToken)).expect(404);
  });
});

describe('the webhook is not trusted blindly', () => {
  it('a message with a wrong or missing signature is refused', async () => {
    const { orderId } = await makeOrder(world, world.customerToken);
    const { reference } = (await start(world.customerToken, orderId)).body.data;
    gateway.charges.get(reference)!.status = 'success';

    await webhook({ event: 'charge.success', data: { reference } }, 'a-forged-secret').expect(401);
    await request(app).post('/api/payments/webhook').send({ event: 'charge.success', data: { reference } }).expect(401);
    expect((await getOrder(orderId)).status).toBe('pending_payment');
  });

  it('a correctly signed message is still double-checked with the gateway', async () => {
    const { orderId } = await makeOrder(world, world.customerToken);
    const { reference } = (await start(world.customerToken, orderId)).body.data;
    // The message SAYS success, but the gateway never charged anyone (its own record is still "pending").
    await webhook({ event: 'charge.success', data: { reference } }).expect(200);
    expect((await getOrder(orderId)).status).toBe('pending_payment');
  });

  it('unknown references and other events are answered with 200 (so the gateway stops retrying)', async () => {
    await webhook({ event: 'charge.success', data: { reference: 'not-ours' } }).expect(200);
    await webhook({ event: 'transfer.success', data: { reference: 'whatever' } }).expect(200);
  });

  it('a payment of the wrong amount is not delivered; it becomes refund_due', async () => {
    const { orderId } = await makeOrder(world, world.customerToken);
    const { reference } = (await start(world.customerToken, orderId)).body.data;
    gateway.charges.get(reference)!.amountKobo = 100; // the gateway says only 1 naira arrived
    const res = await simulate(world.customerToken, reference, 'success').expect(200);
    expect(res.body.data.status).toBe('refund_due');
    expect((await getOrder(orderId)).status).toBe('pending_payment');
  });
});

describe('when the money arrives at the wrong time', () => {
  it('an unpaid order expires, the stock comes back; a late payment becomes refund_due; the admin refunds it once', async () => {
    const { orderId, productId } = await makeOrder(world, world.customerToken, 1000, 2);
    const { reference } = (await start(world.customerToken, orderId)).body.data;
    expect((await Product.findById(productId))!.stock).toBe(8);

    // Pretend the order is 31 minutes old, then run the expiry job.
    await Order.collection.updateOne({ _id: new mongoose.Types.ObjectId(orderId) }, { $set: { createdAt: new Date(Date.now() - 31 * 60 * 1000) } });
    expect(await orderService.expireStale()).toBeGreaterThanOrEqual(1);
    expect((await getOrder(orderId)).status).toBe('expired');
    expect((await Product.findById(productId))!.stock).toBe(10); // the food is available again
    await request(app).patch(`/api/orders/${orderId}/cancel`).set(auth(world.customerToken)).expect(409);

    // The customer pays anyway (they were slow). We cannot deliver, so the money must go back.
    const late = await simulate(world.customerToken, reference, 'success').expect(200);
    expect(late.body.data.status).toBe('refund_due');
    expect((await getOrder(orderId)).status).toBe('expired');

    const id = late.body.data._id;
    await request(app).post(`/api/payments/${id}/refund`).set(auth(world.customerToken)).expect(403);
    const refunded = await request(app).post(`/api/payments/${id}/refund`).set(auth(world.adminToken)).expect(200);
    expect(refunded.body.data.status).toBe('refunded');
    await request(app).post(`/api/payments/${id}/refund`).set(auth(world.adminToken)).expect(409); // never refund twice

    const queue = await request(app).get('/api/payments?status=refund_due').set(auth(world.adminToken)).expect(200);
    expect(queue.body.data.every((p: { status: string }) => p.status === 'refund_due')).toBe(true);
  });

  it('paying the same order twice (two different payments) charges for one and flags the other', async () => {
    const { orderId } = await makeOrder(world, world.customerToken);
    const first = (await start(world.customerToken, orderId)).body.data;
    await simulate(world.customerToken, first.reference, 'success').expect(200);

    // Somehow a second payment for the same order exists and also succeeded at the gateway.
    const second = await Payment.create({ order: orderId, customer: first.customer, provider: 'fake', reference: 'DOUBLE-PAY-1', amountKobo: first.amountKobo });
    gateway.charges.set('DOUBLE-PAY-1', { status: 'success', amountKobo: first.amountKobo, currency: 'NGN' });
    const res = await request(app).get('/api/payments/verify/DOUBLE-PAY-1').set(auth(world.customerToken)).expect(200);

    expect(res.body.data.status).toBe('refund_due');
    expect(await Payment.countDocuments({ order: orderId, status: 'success' })).toBe(1);
    expect(second.status).toBe('pending');
  });

  it('a crash between "payment saved" and "order paid" is repaired the next time we hear about it', async () => {
    const { orderId } = await makeOrder(world, world.customerToken);
    const { reference } = (await start(world.customerToken, orderId)).body.data;
    // Pretend we crashed: the payment says success, the order was never updated.
    await Payment.updateOne({ reference }, { status: 'success', paidAt: new Date() });
    expect((await getOrder(orderId)).status).toBe('pending_payment');

    await request(app).get(`/api/payments/verify/${reference}`).set(auth(world.customerToken)).expect(200);
    expect((await getOrder(orderId)).status).toBe('paid');
  });
});

describe('the real Paystack gateway (the network is faked, so no money moves)', () => {
  const paystack = new PaystackGateway();
  const realKey = env.PAYSTACK_SECRET_KEY;
  const answer = (data: object, status = 200) => new Response(JSON.stringify({ status: status === 200, data }), { status });

  it('initialize sends the amount in kobo, our reference, and the secret key', async () => {
    (env as any).PAYSTACK_SECRET_KEY = 'sk_test_abc';
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(answer({ authorization_url: 'https://checkout.paystack.com/xyz' }));
    const result = await paystack.initialize({ reference: 'R-1', email: 'a@b.com', amountKobo: 500000, callbackUrl: 'http://localhost:3000/payment/callback' });

    const [url, options] = fetchSpy.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('https://api.paystack.co/transaction/initialize');
    expect((options.headers as Record<string, string>).authorization).toBe('Bearer sk_test_abc');
    expect(JSON.parse(String(options.body))).toMatchObject({ email: 'a@b.com', amount: 500000, currency: 'NGN', reference: 'R-1' });
    expect(result.checkoutUrl).toBe('https://checkout.paystack.com/xyz');
    fetchSpy.mockRestore();
  });

  it('verify turns Paystack statuses into our three', async () => {
    for (const [paystackStatus, ours] of [['success', 'success'], ['failed', 'failed'], ['abandoned', 'pending'], ['ongoing', 'pending']]) {
      const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(answer({ status: paystackStatus, amount: 500000, currency: 'NGN' }));
      expect(await paystack.verify('R-1')).toEqual({ status: ours, amountKobo: 500000, currency: 'NGN' });
      fetchSpy.mockRestore();
    }
  });

  it('a Paystack error becomes a clean 502 for our customer', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(answer({}, 400));
    await expect(paystack.verify('R-1')).rejects.toMatchObject({ status: 502 });
    fetchSpy.mockRestore();
  });

  it('checks webhook signatures with HMAC-SHA512 of the raw body', () => {
    const raw = Buffer.from('{"event":"charge.success"}');
    expect(paystack.isValidWebhook(raw, sign('sk_test_abc', raw))).toBe(true);
    expect(paystack.isValidWebhook(raw, sign('another-key', raw))).toBe(false);
    expect(paystack.isValidWebhook(raw, undefined)).toBe(false);
    (env as any).PAYSTACK_SECRET_KEY = realKey;
  });
});
