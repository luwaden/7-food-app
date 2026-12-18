import { isValidObjectId } from 'mongoose';
import { AppError } from '../../shared/AppError';
import type { CategoryRepository } from './category.repository';
import type { ProductRepository } from './product.repository';

// "Rice Dishes" -> "rice-dishes"
function makeSlug(name: string): string {
  return name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

export class CategoryService {
  constructor(
    private categories: CategoryRepository,
    private products: ProductRepository,
  ) {}

  list() {
    return this.categories.listActive();
  }

  async create(name: string) {
    const slug = makeSlug(name);
    if (await this.categories.findBySlug(slug)) {
      throw new AppError('A category with this name already exists', 409);
    }
    return this.categories.create({ name, slug });
  }

  async remove(id: string) {
    if (!isValidObjectId(id)) {
      throw new AppError('Category not found', 404);
    }
    // Products point to categories, so a category that is still used cannot be deleted.
    if ((await this.products.countByCategory(id)) > 0) {
      throw new AppError('This category still has products', 409);
    }
    const deleted = await this.categories.deleteById(id);
    if (!deleted) {
      throw new AppError('Category not found', 404);
    }
  }
}
