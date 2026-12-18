import { AppError } from '../../shared/AppError';
import type { ProductRepository } from '../catalogue/product.repository';
import type { CartRepository } from './cart.repository';

export class CartService {
  constructor(
    private carts: CartRepository,
    private products: ProductRepository,
  ) {}

  // What the customer sees: each line with its CURRENT name, price and stock.
  async getCart(userId: string) {
    const cart = await this.carts.findByUser(userId);
    const items = cart?.items ?? [];

    const products = await this.products.findManyByIds(items.map((item) => String(item.product)));
    const byId = new Map(products.map((product) => [String(product._id), product]));

    const lines = items.map((item) => {
      const product = byId.get(String(item.product));
      if (!product || !product.isActive) {
        return { productId: String(item.product), name: 'Unavailable product', price: 0, quantity: item.quantity, lineTotal: 0, problem: 'No longer available' };
      }
      const problem = product.stock < item.quantity ? `Only ${product.stock} left` : undefined;
      return {
        productId: String(product._id),
        name: product.name,
        price: product.price,
        quantity: item.quantity,
        lineTotal: product.price * item.quantity,
        ...(problem ? { problem } : {}),
      };
    });

    const total = lines.reduce((sum, line) => sum + line.lineTotal, 0);
    return { items: lines, total, canCheckout: lines.length > 0 && lines.every((line) => !line.problem) };
  }

  async addItem(userId: string, productId: string, quantity: number) {
    const product = await this.products.findById(productId);
    if (!product || !product.isActive) {
      throw new AppError('Product not found', 404);
    }

    const items = await this.currentItems(userId);
    const existing = items.find((item) => String(item.product) === productId);
    const newQuantity = (existing?.quantity ?? 0) + quantity; // adding the same product again increases the quantity

    if (newQuantity > product.stock) {
      throw new AppError(`Only ${product.stock} left in stock`, 400);
    }

    if (existing) {
      existing.quantity = newQuantity;
    } else {
      items.push({ product: product._id, quantity });
    }

    await this.carts.saveItems(userId, items);
    return this.getCart(userId);
  }

  async changeQuantity(userId: string, productId: string, quantity: number) {
    const items = await this.currentItems(userId);
    const existing = items.find((item) => String(item.product) === productId);
    if (!existing) {
      throw new AppError('This product is not in your cart', 404);
    }

    const product = await this.products.findById(productId);
    if (!product || quantity > product.stock) {
      throw new AppError('Not enough stock', 400);
    }

    existing.quantity = quantity;
    await this.carts.saveItems(userId, items);
    return this.getCart(userId);
  }

  async removeItem(userId: string, productId: string) {
    const items = await this.currentItems(userId);
    await this.carts.saveItems(userId, items.filter((item) => String(item.product) !== productId));
    return this.getCart(userId);
  }

  async clear(userId: string) {
    await this.carts.clear(userId);
  }

  // The items now in the cart, as plain objects we can change.
  private async currentItems(userId: string) {
    const cart = await this.carts.findByUser(userId);
    return (cart?.items ?? []).map((item) => ({ product: item.product as unknown, quantity: item.quantity }));
  }
}
