// Load the .env file into process.env
import 'dotenv/config';
import { z } from 'zod';

// The RULES for every setting. zod checks the real settings against these rules.
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(4000), // coerce: settings arrive as text, so "4000" becomes 4000
  MONGO_URI: z.string().min(1, 'MONGO_URI is required'), // where the database is
  JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
  ACCESS_TOKEN_MINUTES: z.coerce.number().default(15), // the short-lived token
  REFRESH_TOKEN_DAYS: z.coerce.number().default(7), // the long-lived token
  PUBLIC_URL: z.string().default('http://localhost:4000'), // the address of THIS server (used inside links we create)
  FRONTEND_URL: z.string().default('http://localhost:3000'), // where the payment gateway sends the customer back after paying
  ORDER_EXPIRY_MINUTES: z.coerce.number().default(30), // an order nobody pays for is cancelled after this long
  PAYSTACK_SECRET_KEY: z.string().default(''), // empty = use the free fake payment gateway
  REDIS_URL: z.string().default(''), // empty = Redis features are switched off
  UPLOAD_DIR: z.string().default('uploads'), // offline mode: the folder where pictures are saved
  CLOUDINARY_CLOUD_NAME: z.string().default(''), // empty = save pictures in UPLOAD_DIR instead of Cloudinary
  CLOUDINARY_API_KEY: z.string().default(''),
  CLOUDINARY_API_SECRET: z.string().default(''),
  GEMINI_API_KEY: z.string().default(''), // empty = no Gemini (it reads photos)
  GEMINI_MODEL: z.string().default('gemini-3.5-flash'), // model names change often: check ai.google.dev/gemini-api/docs/models
  GROQ_API_KEY: z.string().default(''), // empty = no Groq (fast text). Both empty = the free fake AI
  GROQ_MODEL: z.string().default('openai/gpt-oss-20b'), // check console.groq.com/docs/models
})
  // A rule about TWO settings together: Cloudinary needs all three values, or none.
  .refine((settings) => [settings.CLOUDINARY_CLOUD_NAME, settings.CLOUDINARY_API_KEY, settings.CLOUDINARY_API_SECRET].filter(Boolean).length % 3 === 0, {
    message: 'Set all three CLOUDINARY_ values, or leave all three empty',
    path: ['CLOUDINARY_CLOUD_NAME'],
  });

// Check the real settings.
const result = envSchema.safeParse(process.env);

if (!result.success) {
  // Show EVERY problem at once, then stop. A pilot's checklist: no take-off with a missing item.
  console.error('Your .env file has problems:');
  for (const issue of result.error.issues) {
    console.error(` - ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}

// From now on the rest of the app imports `env` and gets clean, typed values.
export const env = result.data;
