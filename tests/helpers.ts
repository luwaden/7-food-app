import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import request from 'supertest';
import { app } from '../src/app';
import { connectDatabase } from '../src/config/database';
import { User } from '../src/features/auth/user.model';

// Small helpers shared by the test files.
export const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

export async function registerAndLogin(name: string, role: 'customer' | 'seller') {
  const res = await request(app).post('/api/auth/register').send({ name, email: `${name}@test.com`, password: 'Password123', role });
  return res.body.data as { accessToken: string; refreshToken: string };
}

// An empty database with an admin, a seller, two customers and one category.
export async function makeWorld() {
  await connectDatabase();
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(mongoose.models).map((model) => model.init())); // create the indexes again

  await User.create({ name: 'Admin', email: 'admin@test.com', password: await bcrypt.hash('Password123', 4), role: 'admin' });
  const login = await request(app).post('/api/auth/login').send({ email: 'admin@test.com', password: 'Password123' });
  const adminToken = login.body.data.accessToken as string;

  const sellerToken = (await registerAndLogin('seller', 'seller')).accessToken;
  const customerToken = (await registerAndLogin('customer', 'customer')).accessToken;
  const otherToken = (await registerAndLogin('other', 'customer')).accessToken;
  const category = await request(app).post('/api/categories').set(auth(adminToken)).send({ name: 'Rice Dishes' });

  return { adminToken, sellerToken, customerToken, otherToken, categoryId: category.body.data._id as string };
}

export async function endWorld() {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
}

// A product + a customer cart + a checkout = one unpaid order.
export async function makeOrder(world: { sellerToken: string; categoryId: string }, customerToken: string, price = 2500, quantity = 2) {
  const product = await request(app)
    .post('/api/products')
    .set(auth(world.sellerToken))
    .send({ name: `Plate ${Math.random().toString(36).slice(2, 8)}`, price, stock: 10, category: world.categoryId });
  const productId = product.body.data._id as string;
  await request(app).post('/api/cart/items').set(auth(customerToken)).send({ productId, quantity });
  const order = await request(app).post('/api/orders/checkout').set(auth(customerToken)).send({ deliveryAddress: '12 Allen Avenue, Ikeja' });
  return { orderId: order.body.data._id as string, productId, total: price * quantity };
}

// The smallest valid PNG file (1 pixel). Enough for the "is it a real image?" check.
export const tinyPng = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
