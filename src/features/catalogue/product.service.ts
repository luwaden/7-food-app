import { isValidObjectId } from 'mongoose';
import { getCached, removeCached, setCached } from '../extras/cache';
import { AppError } from '../../shared/AppError';
import type { ImageStorage } from '../uploads/imageStorage';
import type { CategoryRepository } from './category.repository';
import type { ProductRepository } from './product.repository';

type Caller = { id: string; role: string };

const MAX_IMAGES = 5; // pictures per product

// Make user text safe to use inside a search pattern ("a.b" must not mean "a, anything, b").
function escapeRegex(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export class ProductService {
  constructor(
    private products: ProductRepository,
    private categories: CategoryRepository,
    private storage: ImageStorage,
  ) {}

  // List products with search, category filter and pages.
  async list(query: { page?: string; limit?: string; search?: string; category?: string }) {
    const page = Math.max(1, Number(query.page) || 1); // page 1 if missing or wrong
    const limit = Math.min(50, Math.max(1, Number(query.limit) || 10)); // between 1 and 50 items

    const filter: Record<string, unknown> = { isActive: true }; // customers only see active products
    if (query.category) {
      if (!isValidObjectId(String(query.category))) {
        throw new AppError('Invalid category id', 400);
      }
      filter.category = String(query.category);
    }
    if (query.search) filter.name = { $regex: escapeRegex(String(query.search)), $options: 'i' }; // 'i' = ignore capital letters

    const { items, total } = await this.products.search(filter, page, limit);
    return { items, page, limit, total, totalPages: Math.ceil(total / limit) };
  }

  async getById(id: string) {
    const cached = await getCached(`product:${id}`);
    if (cached) return cached;

    const product = await this.products.findDetailed(id);
    if (!product) {
      throw new AppError('Product not found', 404);
    }

    await setCached(`product:${id}`, product, 60); // remember it for 60 seconds
    return product;
  }

  async create(caller: Caller, data: { category: string } & Record<string, unknown>) {
    const category = await this.categories.findById(data.category);
    if (!category || !category.isActive) {
      throw new AppError('Category does not exist', 400);
    }
    return this.products.create({ ...data, seller: caller.id }); // the seller is the logged-in user
  }

  async update(caller: Caller, id: string, changes: Record<string, unknown>) {
    await this.checkOwner(caller, id);
    const product = await this.products.updateById(id, changes);
    await removeCached(`product:${id}`); // the saved copy is old now, throw it away
    return product;
  }

  // We do not really delete. We hide the product, so old orders can still show it.
  async remove(caller: Caller, id: string) {
    await this.checkOwner(caller, id);
    await this.products.updateById(id, { isActive: false });
    await removeCached(`product:${id}`);
  }

  // Add a picture to a product. The seller must own it. `file` was already checked by the upload middleware.
  async addImage(caller: Caller, id: string, file: { buffer: Buffer }) {
    await this.checkOwner(caller, id);

    // 1. Send the file to storage (Cloudinary). We get back a link and a name.
    const stored = await this.storage.save(file.buffer, 'products');

    // 2. Remember the link in our database, unless the product already has 5 pictures.
    const added = await this.products.addImage(id, stored, MAX_IMAGES);
    if (!added) {
      await this.storage.remove(stored.publicId); // do not leave an orphan file behind
      throw new AppError(`A product can have at most ${MAX_IMAGES} pictures`, 409);
    }

    await removeCached(`product:${id}`);
    return this.products.findById(id);
  }

  // Remove one picture: from the database AND from storage.
  async removeImage(caller: Caller, id: string, imageId: string) {
    await this.checkOwner(caller, id);

    const product = await this.products.findById(id);
    const image = product?.images.find((item) => String(item._id) === imageId);
    if (!image) {
      throw new AppError('Image not found', 404);
    }

    await this.products.pullImage(id, imageId);
    await this.storage.remove(image.publicId);
    await removeCached(`product:${id}`);
    return this.products.findById(id);
  }

  // OWNERSHIP: a seller may only change THEIR OWN products. An admin may change any.
  // Having the role "seller" is not enough: it must be THIS seller's product.
  private async checkOwner(caller: Caller, id: string) {
    const product = await this.products.findById(id);
    if (!product) {
      throw new AppError('Product not found', 404);
    }
    if (caller.role !== 'admin' && String(product.seller) !== caller.id) {
      throw new AppError('You can only change your own products', 403);
    }
  }
}
