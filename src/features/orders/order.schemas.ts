import { z } from 'zod';

// The customer sends ONLY the address. The items come from their cart, the prices from the database.
export const checkoutSchema = z.object({
  deliveryAddress: z.string().trim().min(5, 'Enter a delivery address'),
});
