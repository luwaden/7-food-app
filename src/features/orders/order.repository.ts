import { isValidObjectId } from 'mongoose';
import { BaseRepository } from '../../shared/BaseRepository';
import { Order, type IOrder } from './order.model';

// The allowed statuses, taken straight from the schema.
export type OrderStatus = IOrder['status'];

export class OrderRepository extends BaseRepository<IOrder> {
  constructor() {
    super(Order);
  }

  list(filter: Record<string, unknown>) {
    return this.model.find(filter).sort({ createdAt: -1 }); // newest first
  }

  // Orders that have waited for payment since before `cutoff`.
  findStalePending(cutoff: Date) {
    return this.model.find({ status: 'pending_payment', createdAt: { $lt: cutoff } }).limit(100);
  }

  // Find an order ONLY if it belongs to this customer.
  async findOwned(orderId: string, customerId: string) {
    if (!isValidObjectId(orderId)) return null;
    return this.model.findOne({ _id: orderId, customer: customerId });
  }

  // Change the status ONLY IF it is still `from`. Returns true if it changed.
  // If two people click at the same moment, only one of them wins.
  async changeStatusIf(orderId: string, from: OrderStatus, to: OrderStatus): Promise<boolean> {
    const result = await this.model.updateOne({ _id: orderId, status: from }, { status: to });
    return result.modifiedCount === 1;
  }
}
