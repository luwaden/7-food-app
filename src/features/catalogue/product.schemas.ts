import { z } from 'zod';

// Rules for creating a product.
export const createProductSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 letters'),
  description: z.string().trim().optional(),
  price: z.number().int('Price must be a whole number of naira').positive('Price must be more than 0'), // money is never a decimal
  stock: z.number().int().min(0, 'Stock cannot be negative'),
  category: z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid category id'),
});

// For updating, every field becomes optional (send only what changes).
export const updateProductSchema = createProductSchema.partial().extend({
  isActive: z.boolean().optional(),
});
