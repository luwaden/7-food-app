import { BaseRepository } from '../../shared/BaseRepository';
import { Category, type ICategory } from './category.model';

export class CategoryRepository extends BaseRepository<ICategory> {
  constructor() {
    super(Category);
  }

  findBySlug(slug: string) {
    return this.model.findOne({ slug });
  }

  listActive() {
    return this.model.find({ isActive: true }).sort({ name: 1 }); // A to Z
  }
}
