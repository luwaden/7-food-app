import { Router } from 'express';
import { env } from '../../config/env';
import { authenticate, authorize } from '../auth/auth.middleware';
import { UserRepository } from '../auth/user.repository';
import { validate } from '../../shared/validate';
import { OrderRepository } from '../orders/order.repository';
import { paymentGateway } from './gateway';
import { PaymentController } from './payment.controller';
import { PaymentRepository } from './payment.repository';
import { simulateSchema, startPaymentSchema } from './payment.schemas';
import { PaymentService } from './payment.service';

// This feature plugs itself together. It needs orders (to read and mark them paid) and users (for the email).
const paymentService = new PaymentService(new PaymentRepository(), new OrderRepository(), new UserRepository(), paymentGateway);
const paymentController = new PaymentController(paymentService);

export const paymentRoutes = Router();

// The GATEWAY calls this one, not a logged-in person, so there is no login here.
// Its ID card is the signature, checked inside the service.
paymentRoutes.post('/webhook', paymentController.webhook);

// Everything below needs a logged-in user.
paymentRoutes.use(authenticate);

paymentRoutes.post('/', authorize('customer'), validate(startPaymentSchema), paymentController.start);
paymentRoutes.get('/verify/:reference', authorize('customer'), paymentController.verify);
paymentRoutes.get('/', authorize('customer', 'admin'), paymentController.list);
paymentRoutes.post('/:id/refund', authorize('admin'), paymentController.refund);

// A fake "checkout page" button. It only exists in development with the fake gateway.
if (env.NODE_ENV !== 'production' && paymentGateway.name === 'fake') {
  paymentRoutes.post('/dev/simulate', authorize('customer'), validate(simulateSchema), paymentController.simulate);
}
