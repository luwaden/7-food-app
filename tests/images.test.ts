import { existsSync, readdirSync } from 'node:fs';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../src/app';
import { env } from '../src/config/env';
import { auth, endWorld, makeWorld, registerAndLogin, tinyPng } from './helpers';

// These tests use the LOCAL image storage (no Cloudinary keys), so nothing leaves the computer.
let world: Awaited<ReturnType<typeof makeWorld>>;
let productId = '';

const upload = (token: string, id: string, file: Buffer = tinyPng, options: { filename?: string; contentType?: string; field?: string } = {}) =>
  request(app)
    .post(`/api/products/${id}/images`)
    .set(auth(token))
    .attach(options.field ?? 'image', file, { filename: options.filename ?? 'jollof.png', contentType: options.contentType ?? 'image/png' });

const filesOnDisk = () => (existsSync(path.join(env.UPLOAD_DIR, 'products')) ? readdirSync(path.join(env.UPLOAD_DIR, 'products')).length : 0);

beforeAll(async () => {
  world = await makeWorld();
  const res = await request(app).post('/api/products').set(auth(world.sellerToken)).send({ name: 'Jollof', price: 2500, stock: 5, category: world.categoryId });
  productId = res.body.data._id;
});
afterAll(endWorld);

describe('uploading a product picture', () => {
  it('the owner uploads a picture; it is saved, linked to the product and can be opened', async () => {
    const res = await upload(world.sellerToken, productId).expect(201);
    expect(res.body.data.images).toHaveLength(1);

    const { url, publicId } = res.body.data.images[0];
    expect(publicId).toMatch(/^products\/[a-f0-9]+\.png$/); // a random name, NOT "jollof.png"
    expect(existsSync(path.join(env.UPLOAD_DIR, publicId))).toBe(true);

    const shown = await request(app).get(new URL(url).pathname).expect(200); // the browser can load it
    expect(shown.headers['content-type']).toContain('image/png');
  });

  it('is refused for people who may not: no login, a customer, another seller', async () => {
    await request(app).post(`/api/products/${productId}/images`).attach('image', tinyPng, { filename: 'a.png', contentType: 'image/png' }).expect(401);
    await upload(world.customerToken, productId).expect(403);
    const second = await registerAndLogin('seller2', 'seller');
    await upload(second.accessToken, productId).expect(403);
  });

  it('an admin may upload for any product', async () => {
    await upload(world.adminToken, productId).expect(201);
  });

  it('refuses a file that is not an image, even when it lies about its type', async () => {
    const before = filesOnDisk();
    await upload(world.sellerToken, productId, Buffer.from('<?php echo "virus"; ?>'), { filename: 'cake.png', contentType: 'image/png' }).expect(400); // lies: says PNG
    await upload(world.sellerToken, productId, tinyPng, { filename: 'notes.txt', contentType: 'text/plain' }).expect(415); // honest, but not an image
    expect(filesOnDisk()).toBe(before);
  });

  it('refuses a missing file, a file in the wrong field, and a file that is too big', async () => {
    await request(app).post(`/api/products/${productId}/images`).set(auth(world.sellerToken)).expect(400);
    await upload(world.sellerToken, productId, tinyPng, { field: 'photo' }).expect(400);
    const huge = Buffer.concat([tinyPng, Buffer.alloc(6 * 1024 * 1024)]); // 6 MB, limit is 5 MB
    await upload(world.sellerToken, productId, huge).expect(413);
  });

  it('a made-up product id is 404, not a crash', async () => {
    await upload(world.sellerToken, 'abc').expect(404);
  });

  it('a product holds at most 5 pictures; the extra file is not left behind', async () => {
    const made = await request(app).post('/api/products').set(auth(world.sellerToken)).send({ name: 'Five', price: 1000, stock: 5, category: world.categoryId });
    const id = made.body.data._id;
    for (let i = 0; i < 4; i++) await upload(world.sellerToken, id).expect(201);

    const before = filesOnDisk();
    const [a, b] = await Promise.all([upload(world.sellerToken, id), upload(world.sellerToken, id)]); // two at once for the LAST place
    expect([a.status, b.status].sort()).toEqual([201, 409]);
    expect(filesOnDisk()).toBe(before + 1); // the loser's file was deleted
  });
});

describe('removing a picture', () => {
  it('removes it from the product and from storage; only the owner may', async () => {
    const made = await request(app).post('/api/products').set(auth(world.sellerToken)).send({ name: 'Remove me', price: 1000, stock: 5, category: world.categoryId });
    const id = made.body.data._id;
    const withImage = await upload(world.sellerToken, id).expect(201);
    const image = withImage.body.data.images[0];

    await request(app).delete(`/api/products/${id}/images/${image._id}`).set(auth(world.customerToken)).expect(403);
    const res = await request(app).delete(`/api/products/${id}/images/${image._id}`).set(auth(world.sellerToken)).expect(200);
    expect(res.body.data.images).toHaveLength(0);
    expect(existsSync(path.join(env.UPLOAD_DIR, image.publicId))).toBe(false);

    await request(app).delete(`/api/products/${id}/images/${image._id}`).set(auth(world.sellerToken)).expect(404);
  });
});
