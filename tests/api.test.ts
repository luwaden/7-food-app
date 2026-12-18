import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { connectDatabase } from '../src/config/database';
import { User } from '../src/features/auth/user.model';

// These tests start from an EMPTY database each time.
// You need MongoDB running first:  docker compose up -d
let adminToken = '';
let sellerToken = '';
let customerToken = '';
let otherToken = '';
let categoryId = '';
let productId = '';

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function registerAndLogin(name: string, role: 'customer' | 'seller') {
  const email = `${name}@test.com`;
  const res = await request(app).post('/api/auth/register').send({ name, email, password: 'Password123', role });
  return res.body.data as { accessToken: string; refreshToken: string };
}

beforeAll(async () => {
  await connectDatabase();
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((model) => model.init())); // create the indexes again

  // Admins cannot register themselves, so we create one directly.
  await User.create({ name: 'Admin', email: 'admin@test.com', password: await bcrypt.hash('Password123', 4), role: 'admin' });
  const login = await request(app).post('/api/auth/login').send({ email: 'admin@test.com', password: 'Password123' });
  adminToken = login.body.data.accessToken;

  sellerToken = (await registerAndLogin('seller', 'seller')).accessToken;
  customerToken = (await registerAndLogin('customer', 'customer')).accessToken;
  otherToken = (await registerAndLogin('other', 'customer')).accessToken;
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});

describe('auth', () => {
  it('rejects bad input with 422', async () => {
    await request(app).post('/api/auth/register').send({ name: 'x', email: 'nope', password: '1' }).expect(422);
  });
  it('nobody can register as admin', async () => {
    await request(app).post('/api/auth/register').send({ name: 'Sneaky', email: 's@test.com', password: 'Password123', role: 'admin' }).expect(422);
  });
  it('never returns the password', async () => {
    const res = await request(app).get('/api/auth/me').set(auth(customerToken)).expect(200);
    expect(res.body.data.password).toBeUndefined();
  });
  it('rejects a request without a token', async () => {
    await request(app).get('/api/auth/me').expect(401);
  });
  it('a refresh token works only once, and not after logout', async () => {
    const { refreshToken } = await registerAndLogin('refresher', 'customer');
    const first = await request(app).post('/api/auth/refresh').send({ refreshToken }).expect(200);
    await request(app).post('/api/auth/refresh').send({ refreshToken }).expect(401); // the old one is used up
    await request(app).post('/api/auth/logout').send({ refreshToken: first.body.data.refreshToken }).expect(200);
    await request(app).post('/api/auth/refresh').send({ refreshToken: first.body.data.refreshToken }).expect(401);
  });
  it('a refresh token cannot be used as an access token', async () => {
    const { refreshToken } = await registerAndLogin('mixer', 'customer');
    await request(app).get('/api/auth/me').set(auth(refreshToken)).expect(401);
  });
});

describe('catalogue', () => {
  it('only an admin creates categories', async () => {
    await request(app).post('/api/categories').set(auth(customerToken)).send({ name: 'Rice' }).expect(403);
    const res = await request(app).post('/api/categories').set(auth(adminToken)).send({ name: 'Rice Dishes' }).expect(201);
    categoryId = res.body.data._id;
  });
  it('a seller creates a product; a customer cannot', async () => {
    const body = { name: 'Jollof Rice', price: 2500, stock: 3, category: categoryId };
    await request(app).post('/api/products').set(auth(customerToken)).send(body).expect(403);
    const res = await request(app).post('/api/products').set(auth(sellerToken)).send(body).expect(201);
    productId = res.body.data._id;
  });
  it('a price must be a whole number of naira', async () => {
    await request(app).post('/api/products').set(auth(sellerToken)).send({ name: 'Half Naira', price: 2500.5, stock: 3, category: categoryId }).expect(422);
  });
  it("a seller cannot change another seller's product", async () => {
    const second = await registerAndLogin('seller2', 'seller');
    await request(app).patch(`/api/products/${productId}`).set(auth(second.accessToken)).send({ price: 1 }).expect(403);
  });
  it('a made-up id is "not found", not a crash', async () => {
    await request(app).get('/api/products/abc').expect(404);
    await request(app).get('/api/products?category=abc').expect(400);
  });
  it('anyone can search', async () => {
    const res = await request(app).get('/api/products?search=jollof').expect(200);
    expect(res.body.data.items).toHaveLength(1);
  });
});

describe('cart, orders and payments', () => {
  let orderId = '';

  it('the cart price comes from the product', async () => {
    const res = await request(app).post('/api/cart/items').set(auth(customerToken)).send({ productId, quantity: 2 }).expect(200);
    expect(res.body.data.total).toBe(5000);
  });

  it('checkout turns the cart into an unpaid order and empties the cart', async () => {
    const res = await request(app).post('/api/orders/checkout').set(auth(customerToken)).send({ deliveryAddress: '12 Allen Avenue, Ikeja' }).expect(201);
    expect(res.body.data.status).toBe('pending_payment');
    orderId = res.body.data._id;
    const cart = await request(app).get('/api/cart').set(auth(customerToken));
    expect(cart.body.data.items).toHaveLength(0);
  });

  it('cannot add more than the stock', async () => {
    await request(app).post('/api/cart/items').set(auth(customerToken)).send({ productId, quantity: 2 }).expect(400); // only 1 left
  });

  it("cannot see someone else's order", async () => {
    await request(app).get(`/api/orders/${orderId}`).set(auth(otherToken)).expect(404);
  });

  it('a failed payment keeps the order unpaid', async () => {
    const start = await request(app).post('/api/payments').set(auth(customerToken)).send({ orderId }).expect(201);
    expect(start.body.data.amountKobo).toBe(500000); // 5000 naira = 500,000 kobo, calculated from the ORDER
    await request(app).post('/api/payments/dev/simulate').set(auth(customerToken)).send({ reference: start.body.data.reference, outcome: 'failed' }).expect(200);
    const res = await request(app).get(`/api/orders/${orderId}`).set(auth(customerToken));
    expect(res.body.data.status).toBe('pending_payment');
  });

  it('a good payment pays the order, and it cannot be paid twice', async () => {
    const start = await request(app).post('/api/payments').set(auth(customerToken)).send({ orderId }).expect(201); // a failed try does not block a new one
    await request(app).post('/api/payments/dev/simulate').set(auth(customerToken)).send({ reference: start.body.data.reference, outcome: 'success' }).expect(200);
    const res = await request(app).get(`/api/orders/${orderId}`).set(auth(customerToken));
    expect(res.body.data.status).toBe('paid');
    await request(app).post('/api/payments').set(auth(customerToken)).send({ orderId }).expect(409);
  });

  it('only an admin can mark an order delivered', async () => {
    await request(app).patch(`/api/orders/${orderId}/deliver`).set(auth(customerToken)).expect(403);
    await request(app).patch(`/api/orders/${orderId}/deliver`).set(auth(adminToken)).expect(200);
  });

  it('two customers cannot both buy the last item', async () => {
    const made = await request(app).post('/api/products').set(auth(sellerToken)).send({ name: 'Last Plate', price: 1000, stock: 1, category: categoryId });
    const lastId = made.body.data._id;
    for (const token of [customerToken, otherToken]) {
      await request(app).post('/api/cart/items').set(auth(token)).send({ productId: lastId, quantity: 1 });
    }
    const checkout = (token: string) => request(app).post('/api/orders/checkout').set(auth(token)).send({ deliveryAddress: '12 Allen Avenue, Ikeja' });
    const [a, b] = await Promise.all([checkout(customerToken), checkout(otherToken)]);
    expect([a.status, b.status].sort()).toEqual([201, 409]);
  });
});
