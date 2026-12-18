import { z } from 'zod';

const productId = z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid product id');

export const addItemSchema = z.object({
  productId,
  quantity: z.number().int().min(1).max(50).default(1),
});

export const changeQuantitySchema = z.object({
  quantity: z.number().int().min(1).max(50),
});
