import { isValidObjectId, type HydratedDocument, type Model, type UpdateQuery } from 'mongoose';

// A REPOSITORY is the only place that talks to the database for one kind of data.
// Services say "give me the user with this email"; they never write database queries.
//
// BaseRepository holds the four things EVERY kind of data needs.
// The <T> means "any kind of data": users, products, orders...
export class BaseRepository<T> {
  constructor(protected readonly model: Model<T>) {}

  async findById(id: string) {
    if (!isValidObjectId(id)) return null; // a fake id is simply "not found"
    return this.model.findById(id);
  }

  // Save a new document. The schema rules (required, enum, min...) are checked first.
  async create(data: Record<string, unknown>): Promise<HydratedDocument<T>> {
    const created = await this.model.create(data as any); // "as any": we already validated the data with zod
    return created as HydratedDocument<T>;
  }

  async updateById(id: string, changes: UpdateQuery<T>) {
    if (!isValidObjectId(id)) return null;
    // returnDocument:'after' gives back the UPDATED document; runValidators re-checks the schema rules.
    return this.model.findByIdAndUpdate(id, changes, { returnDocument: 'after', runValidators: true });
  }

  async deleteById(id: string) {
    if (!isValidObjectId(id)) return null;
    return this.model.findByIdAndDelete(id);
  }
}
