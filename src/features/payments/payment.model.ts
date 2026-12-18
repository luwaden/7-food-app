import { InferSchemaType, Schema, model } from 'mongoose';

// A payment is a RECORD of one payment attempt for an order. We keep every attempt, failed ones too.
// Its life:   pending ──> success                (the normal road)
//                     └─> failed                 (the customer's bank said no: they may try again)
//             success ──> refund_due ──> refunded (we took money but cannot deliver: pay it back)
const paymentSchema = new Schema(
  {
    order: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    customer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    provider: { type: String, enum: ['paystack', 'fake'], required: true },
    reference: { type: String, required: true, unique: true }, // our receipt number; the gateway uses the same one
    amountKobo: { type: Number, required: true, min: 1 }, // money = a whole number of KOBO (see shared/money.ts)
    currency: { type: String, default: 'NGN' },
    status: { type: String, enum: ['pending', 'success', 'failed', 'refund_due', 'refunded'], default: 'pending' },
    checkoutUrl: { type: String, default: '' }, // the gateway's page where the customer pays
    note: { type: String, default: '' }, // why it failed, or why a refund is due
    paidAt: { type: Date },
  },
  { timestamps: true },
);

// SAFETY NETS. The database itself refuses these, even if our code has a bug or two requests arrive together.
// 1) At most ONE payment link waiting per order (a double click gets the same link, not a second one).
paymentSchema.index({ order: 1, status: 1 }, { unique: true, partialFilterExpression: { status: 'pending' }, name: 'one_pending_per_order' });
// 2) At most ONE successful payment per order (nobody is charged twice for the same order).
paymentSchema.index({ order: 1 }, { unique: true, partialFilterExpression: { status: 'success' }, name: 'one_success_per_order' });

export type IPayment = InferSchemaType<typeof paymentSchema>;
export type PaymentStatus = IPayment['status'];
export const Payment = model<IPayment>('Payment', paymentSchema);
