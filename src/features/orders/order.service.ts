import { isValidObjectId } from 'mongoose';
import { env } from '../../config/env';
import { AppError } from '../../shared/AppError';
import type { CartRepository } from '../cart/cart.repository';
import type { ProductRepository } from '../catalogue/product.repository';
import type { OrderRepository } from './order.repository';

type Caller = { id: string; role: string };
type Reserved = { productId: string; quantity: number };

export class OrderService {
  constructor(
    private orders: OrderRepository,
    private carts: CartRepository,
    private products: ProductRepository,
  ) {}

  // Turn the customer's cart into an order.
  async checkout(customerId: string, input: { deliveryAddress: string }) {
    const cart = await this.carts.findByUser(customerId);
    if (!cart || cart.items.length === 0) {
      throw new AppError('Your cart is empty', 400);
    }

    const reserved: Reserved[] = []; // stock we already took (so we can give it back if something fails)

    try {
      const lines = [];

      for (const item of cart.items) {
        const product = await this.products.findById(String(item.product));
        if (!product || !product.isActive) {
          throw new AppError('A product in your cart is no longer available', 409);
        }

        // Take the stock ONLY IF enough is left (one atomic step, see ProductRepository).
        const ok = await this.products.reserveStock(String(product._id), item.quantity);
        if (!ok) {
          throw new AppError(`Not enough stock for ${product.name}`, 409);
        }
        reserved.push({ productId: String(product._id), quantity: item.quantity });

        // The price comes from the database, never from the customer.
        lines.push({ product: product._id, name: product.name, price: product.price, quantity: item.quantity });
      }

      const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
      const order = await this.orders.create({ customer: customerId, items: lines, total, deliveryAddress: input.deliveryAddress });

      await this.carts.clear(customerId); // the cart is empty now
      return order;
    } catch (error) {
      await this.restock(reserved); // something failed, so undo what we reserved
      throw error;
    }
  }

  // A customer sees their own orders. An admin sees all orders.
  list(caller: Caller, status?: string) {
    const filter: Record<string, unknown> = caller.role === 'admin' ? {} : { customer: caller.id };
    if (status) filter.status = status;
    return this.orders.list(filter);
  }

  // Get one order. If it belongs to someone else we say "not found", so nobody can even guess it exists.
  async getOrder(caller: Caller, orderId: string) {
    if (!isValidObjectId(orderId)) {
      throw new AppError('Order not found', 404);
    }
    const order = await this.orders.findById(orderId);
    const isOwner = order && String(order.customer) === caller.id;
    if (!order || (caller.role !== 'admin' && !isOwner)) {
      throw new AppError('Order not found', 404);
    }
    return order;
  }

  // Cancel an order that has not been paid yet, and give the stock back.
  async cancel(caller: Caller, orderId: string) {
    const order = await this.getOrder(caller, orderId); // also checks ownership

    // Change the status only if it is STILL pending_payment (protects against double clicks).
    const changed = await this.orders.changeStatusIf(orderId, 'pending_payment', 'cancelled');
    if (!changed) {
      throw new AppError('Only unpaid orders can be cancelled', 409);
    }

    await this.restock(order.items.map((item) => ({ productId: String(item.product), quantity: item.quantity })));
    return this.getOrder(caller, orderId);
  }

  // Admin only: mark a paid order as delivered.
  async markDelivered(orderId: string) {
    if (!isValidObjectId(orderId)) {
      throw new AppError('Order not found', 404);
    }
    const changed = await this.orders.changeStatusIf(orderId, 'paid', 'delivered');
    if (!changed) {
      throw new AppError('Only paid orders can be delivered', 409);
    }
    return this.orders.findById(orderId);
  }

  // An order nobody pays for would keep the food "reserved" forever. After ORDER_EXPIRY_MINUTES we cancel it
  // and give the stock back. (Like a restaurant table held for 30 minutes, then given to the next guest.)
  async expireStale(): Promise<number> {
    const cutoff = new Date(Date.now() - env.ORDER_EXPIRY_MINUTES * 60 * 1000);
    const stale = await this.orders.findStalePending(cutoff);

    let expired = 0;
    for (const order of stale) {
      // Only if it is STILL waiting. If the customer paid a second ago, this changes nothing.
      const changed = await this.orders.changeStatusIf(String(order._id), 'pending_payment', 'expired');
      if (!changed) continue;
      await this.restock(order.items.map((item) => ({ productId: String(item.product), quantity: item.quantity })));
      expired++;
    }
    return expired;
  }

  // Put stock back.
  private async restock(items: Reserved[]) {
    for (const item of items) {
      await this.products.releaseStock(item.productId, item.quantity);
    }
  }
}
