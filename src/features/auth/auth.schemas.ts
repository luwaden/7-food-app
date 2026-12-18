import { z } from 'zod';

// The rules for the body of POST /api/auth/register
export const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 letters'),
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  role: z.enum(['customer', 'seller']).default('customer'), // nobody can register as admin
});

// The rules for the body of POST /api/auth/login
export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email'),
  password: z.string().min(1, 'Password is required'),
});

// Used by refresh and logout
export const refreshSchema = z.object({
  refreshToken: z.string().min(20, 'refreshToken is required'),
});
