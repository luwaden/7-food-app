import { BaseRepository } from '../../shared/BaseRepository';
import { Cart, type ICart } from './cart.model';

export type CartItem = { product: unknown; quantity: number };

export class CartRepository extends BaseRepository<ICart> {
  constructor() {
    super(Cart);
  }

  findByUser(userId: string) {
    return this.model.findOne({ user: userId });
  }

  // "Upsert" = update it if it exists, otherwise create it.
  // So the cart is created the first time the customer needs it.
  saveItems(userId: string, items: CartItem[]) {
    return this.model.findOneAndUpdate(
      { user: userId },
      { $set: { items } },
      { upsert: true, returnDocument: 'after', runValidators: true },
    );
  }

  clear(userId: string) {
    return this.model.updateOne({ user: userId }, { $set: { items: [] } });
  }
}
