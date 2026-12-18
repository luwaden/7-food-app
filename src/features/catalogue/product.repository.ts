import { isValidObjectId } from 'mongoose';
import { BaseRepository } from '../../shared/BaseRepository';
import { Product, type IProduct } from './product.model';

export class ProductRepository extends BaseRepository<IProduct> {
  constructor() {
    super(Product);
  }

  // One page of products, plus the total count (so the frontend can show "page 2 of 5").
  async search(filter: Record<string, unknown>, page: number, limit: number) {
    // Run both database questions at the same time.
    const [items, total] = await Promise.all([
      this.model
        .find(filter)
        .populate('category', 'name slug') // swap the stored id for the category's name and slug
        .populate('seller', 'name') // ...and the seller's name
        .sort({ createdAt: -1 }) // newest first
        .skip((page - 1) * limit) // skip the earlier pages
        .limit(limit), // take only one page
      this.model.countDocuments(filter),
    ]);
    return { items, total };
  }

  // One product, with category and seller details filled in.
  async findDetailed(id: string) {
    if (!isValidObjectId(id)) return null; // a fake id is simply "not found"
    return this.model.findOne({ _id: id, isActive: true }).populate('category', 'name slug').populate('seller', 'name');
  }

  findManyByIds(ids: string[]) {
    return this.model.find({ _id: { $in: ids } });
  }

  countByCategory(categoryId: string) {
    return this.model.countDocuments({ category: categoryId, isActive: true });
  }

  // The products a customer could buy right now (active and in stock). The AI shopping assistant reads these.
  findInStock(limit: number) {
    return this.model.find({ isActive: true, stock: { $gt: 0 } }).populate('category', 'name').sort({ createdAt: -1 }).limit(limit);
  }

  // Take `quantity` out of stock, but ONLY IF enough is left.
  // The check and the change happen in ONE step, so two buyers can never both get the last item.
  // Returns true if it worked, false if there was not enough.
  async reserveStock(productId: string, quantity: number): Promise<boolean> {
    const result = await this.model.updateOne(
      { _id: productId, isActive: true, stock: { $gte: quantity } },
      { $inc: { stock: -quantity } },
    );
    return result.modifiedCount === 1;
  }

  // Put stock back (when an order fails or is cancelled).
  async releaseStock(productId: string, quantity: number): Promise<void> {
    await this.model.updateOne({ _id: productId }, { $inc: { stock: quantity } });
  }

  // Add a picture, but ONLY IF the product has fewer than `max` pictures. One atomic step, like reserveStock.
  // "images.4 does not exist" means "there is no 5th picture yet".
  async addImage(productId: string, image: { url: string; publicId: string }, max: number): Promise<boolean> {
    if (!isValidObjectId(productId)) return false;
    const result = await this.model.updateOne({ _id: productId, [`images.${max - 1}`]: { $exists: false } }, { $push: { images: image } });
    return result.modifiedCount === 1;
  }

  // Remove one picture (by its own id) from the product.
  async pullImage(productId: string, imageId: string): Promise<void> {
    await this.model.updateOne({ _id: productId }, { $pull: { images: { _id: imageId } } });
  }
}
