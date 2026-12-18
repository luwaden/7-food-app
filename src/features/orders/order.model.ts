import { InferSchemaType, Schema, model } from 'mongoose';

// One line of an order. We COPY the name and price, so an old order never changes
// when the product's price changes later (like a printed receipt).
const orderItemSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    name: { type: String, required: true },
    price: { type: Number, required: true },
    quantity: { type: Number, required: true, min: 1 },
  },
  { _id: false },
);

const orderSchema = new Schema(
  {
    customer: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    items: { type: [orderItemSchema], required: true },
    total: { type: Number, required: true },
    deliveryAddress: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['pending_payment', 'paid', 'delivered', 'cancelled', 'expired'],
      default: 'pending_payment', // every new order waits for payment. Nobody paid in time = expired
    },
  },
  { timestamps: true },
);

orderSchema.index({ customer: 1, createdAt: -1 }); // "my orders, newest first" is fast

export type IOrder = InferSchemaType<typeof orderSchema>;
export const Order = model<IOrder>('Order', orderSchema);
