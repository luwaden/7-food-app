import cors from 'cors';
import express from 'express';
import mongoose from 'mongoose';
import { env } from './config/env';
import { AppError } from './shared/AppError';
import { errorHandler } from './shared/errorHandler';
import { authRoutes } from './features/auth/auth.routes';
import { categoryRoutes } from './features/catalogue/category.routes';
import { productRoutes } from './features/catalogue/product.routes';
import { cartRoutes } from './features/cart/cart.routes';
import { orderRoutes } from './features/orders/order.routes';
import { paymentRoutes } from './features/payments/payment.routes';
import { rateLimit } from './features/extras/rateLimit';
import { aiRoutes } from './features/ai/ai.routes';

// A payment webhook is signed over the EXACT bytes the gateway sent, so we keep a copy of those raw bytes on the request.
declare global {
  namespace Express {
    interface Request {
      rawBody?: Buffer;
    }
  }
}

// The Express application. server.ts starts it; the tests use it directly.
export const app = express();

app.use(cors()); // allow a browser frontend to call us
// Turn a JSON request body into req.body. "verify" runs first and keeps the raw bytes for webhook signatures.
app.use(express.json({ verify: (req, _res, buf) => void ((req as express.Request).rawBody = buf) }));

// A simple route to check that the server and database are alive.
app.get('/api/health', (_req, res) => {
  const databaseConnected = mongoose.connection.readyState === 1;
  res.json({ success: true, message: 'Server is running', databaseConnected });
});

// Pictures saved by the local image storage (the offline stand-in for Cloudinary) are served from here.
app.use('/uploads', express.static(env.UPLOAD_DIR));

app.use('/api', rateLimit('all', 100, 60, ['/payments/webhook'])); // 100 requests per minute for everyone, except the payment gateway's messages
app.use('/api/auth/login', rateLimit('login', 5, 60)); // only 5 login tries per minute
app.use('/api/ai', rateLimit('ai', 10, 60)); // every AI call costs money: 10 per minute

// Each feature plugs in with ONE line. Remove a line and that feature disappears.
app.use('/api/auth', authRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/ai', aiRoutes);

// If no route matched, create a "not found" error...
app.use((_req, _res, next) => {
  next(new AppError('Route not found', 404));
});

// ...and the error handler MUST be the last thing.
app.use(errorHandler);
