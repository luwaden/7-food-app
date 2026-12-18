import { InferSchemaType, Schema, model } from 'mongoose';

// A picture of the product. The file itself lives on Cloudinary (or in the local uploads folder).
// We keep only the link to SHOW it (url) and the name to FIND it again when we delete it (publicId).
const imageSchema = new Schema({
  url: { type: String, required: true },
  publicId: { type: String, required: true },
});

const productSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    price: { type: Number, required: true, min: 0 }, // price can never be negative
    stock: { type: Number, default: 0, min: 0 }, // how many we have left
    images: { type: [imageSchema], default: [] }, // the first one is the main picture
    // RELATIONSHIPS: we store only the id of the category and of the seller.
    category: { type: Schema.Types.ObjectId, ref: 'Category', required: true },
    seller: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    isActive: { type: Boolean, default: true }, // false = hidden from customers (our "delete")
  },
  { timestamps: true },
);

// An index is like the index of a book: MongoDB finds products by category faster.
productSchema.index({ category: 1, price: 1 });

export type IProduct = InferSchemaType<typeof productSchema>;
export const Product = model<IProduct>('Product', productSchema);
