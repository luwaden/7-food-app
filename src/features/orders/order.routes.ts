import { Router } from 'express';
import { authenticate, authorize } from '../auth/auth.middleware';
import { validate } from '../../shared/validate';
import { CartRepository } from '../cart/cart.repository';
import { ProductRepository } from '../catalogue/product.repository';
import { OrderController } from './order.controller';
import { OrderRepository } from './order.repository';
import { checkoutSchema } from './order.schemas';
import { OrderService } from './order.service';

// This feature plugs itself together. It needs the cart and the product repositories.
export const orderService = new OrderService(new OrderRepository(), new CartRepository(), new ProductRepository());
const orderController = new OrderController(orderService);

export const orderRoutes = Router();

orderRoutes.use(authenticate); // every order route needs a logged-in user

orderRoutes.post('/checkout', authorize('customer'), validate(checkoutSchema), orderController.checkout);
orderRoutes.get('/', orderController.list);
orderRoutes.get('/:id', orderController.getOne);
orderRoutes.patch('/:id/cancel', orderController.cancel);
orderRoutes.patch('/:id/deliver', authorize('admin'), orderController.deliver);

// Every minute: cancel the orders nobody paid for in time. server.ts starts this once.
// (Safe even if several servers run it: the status change only works for ONE of them.)
export function startOrderExpiry() {
  const timer = setInterval(() => {
    orderService.expireStale().catch((error) => console.error('Order expiry failed:', error));
  }, 60 * 1000);
  timer.unref(); // do not keep the program alive just because of this timer
  return timer;
}
