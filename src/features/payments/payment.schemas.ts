import { z } from 'zod';

// Start paying. Notice: NO amount. The amount comes from the order in our database, never from the customer.
export const startPaymentSchema = z.object({
  orderId: z.string().regex(/^[a-f0-9]{24}$/i, 'Invalid order id'),
});

// Only for the fake gateway in development: "the customer pressed Pay (or Cancel) on the checkout page".
export const simulateSchema = z.object({
  reference: z.string().min(5, 'reference is required'),
  outcome: z.enum(['success', 'failed']),
});
