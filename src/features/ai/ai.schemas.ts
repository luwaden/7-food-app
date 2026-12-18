import { z } from 'zod';

// ---- What a PERSON may send us ----

export const describeSchema = z.object({
  name: z.string().trim().min(2).max(100),
  ingredients: z.array(z.string().trim().max(40)).max(10).optional(),
});

export const assistantSchema = z.object({
  message: z.string().trim().min(2, 'Tell me what you feel like eating').max(300),
});

// ---- What the AI may send BACK (we check it like any other input) ----

export const productCopySchema = z.object({
  description: z.string().min(10).max(400),
  tags: z.array(z.string().trim().max(30)).max(8).default([]),
});

export const listingDraftSchema = z.object({
  isFood: z.boolean().default(true), // the AI says "this is not food" instead of inventing a dish
  name: z.string().trim().min(2).max(100),
  description: z.string().min(10).max(400),
  ingredients: z.array(z.string().trim().max(40)).max(12).default([]),
  tags: z.array(z.string().trim().max(30)).max(8).default([]),
  categoryId: z.string().nullable().default(null), // checked against our real categories afterwards
});

export const assistantAnswerSchema = z.object({
  reply: z.string().min(1).max(600),
  productIds: z.array(z.string()).max(5).default([]), // checked against our real products afterwards
});
