import { InferSchemaType, Schema, model } from 'mongoose';

// ONE cart per customer. The items live INSIDE the cart document ("embedded"),
// because a cart is always read and changed as a whole.
// We store only product id + quantity. Prices are read live from the product,
// so a cart can never hold an old or fake price.
const cartItemSchema = new Schema(
  {
    product: { type: Schema.Types.ObjectId, ref: 'Product', required: true },
    quantity: { type: Number, required: true, min: 1, max: 50 },
  },
  { _id: false }, // items do not need their own id
);

const cartSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true }, // unique: one cart per user
    items: { type: [cartItemSchema], default: [] },
  },
  { timestamps: true },
);

export type ICart = InferSchemaType<typeof cartSchema>;
export const Cart = model<ICart>('Cart', cartSchema);
