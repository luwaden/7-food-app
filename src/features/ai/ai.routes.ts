import { Router } from 'express';
import { authenticate, authorize } from '../auth/auth.middleware';
import { validate } from '../../shared/validate';
import { CategoryRepository } from '../catalogue/category.repository';
import { ProductRepository } from '../catalogue/product.repository';
import { uploadImage } from '../uploads/upload.middleware';
import { AiClient } from './ai.client';
import { AiController } from './ai.controller';
import { assistantSchema, describeSchema } from './ai.schemas';
import { AiService } from './ai.service';
import { FakeProvider } from './fake.provider';
import { GeminiProvider } from './gemini.provider';
import { GroqProvider } from './groq.provider';

// This feature plugs itself together. The ORDER of the providers is the order we try them:
// Groq first (fast, cheap, text only), then Gemini (reads photos too), and the free fake one when there are no keys.
const aiClient = new AiClient([new GroqProvider(), new GeminiProvider(), new FakeProvider()]);
const aiService = new AiService(aiClient, new ProductRepository(), new CategoryRepository());
const aiController = new AiController(aiService);

export const aiRoutes = Router();

// For sellers: write the description, or draft the whole listing from a photo.
aiRoutes.post('/describe', authenticate, authorize('seller', 'admin'), validate(describeSchema), aiController.describe);
aiRoutes.post('/listing-from-photo', authenticate, authorize('seller', 'admin'), uploadImage, aiController.listingFromPhoto);

// For customers: "what should I eat?"
aiRoutes.post('/assistant', authenticate, authorize('customer'), validate(assistantSchema), aiController.assistant);
