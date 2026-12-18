import { isValidObjectId } from 'mongoose';
import { BaseRepository } from '../../shared/BaseRepository';
import { Payment, type IPayment, type PaymentStatus } from './payment.model';

export class PaymentRepository extends BaseRepository<IPayment> {
  constructor() {
    super(Payment);
  }

  findByReference(reference: string) {
    return this.model.findOne({ reference });
  }

  // The payment link that is still waiting for this order (if any).
  findPendingForOrder(orderId: string) {
    if (!isValidObjectId(orderId)) return null;
    return this.model.findOne({ order: orderId, status: 'pending' });
  }

  // Change the status ONLY IF it is still `from`. Returns the updated payment, or null if someone else got there first.
  // Webhook and "verify" can arrive at the same moment: only one of them wins.
  markIf(reference: string, from: PaymentStatus, changes: Record<string, unknown>) {
    return this.model.findOneAndUpdate({ reference, status: from }, { $set: changes }, { returnDocument: 'after' });
  }

  list(filter: Record<string, unknown>) {
    return this.model.find(filter).sort({ createdAt: -1 });
  }
}
