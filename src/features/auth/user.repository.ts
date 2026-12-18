import { BaseRepository } from '../../shared/BaseRepository';
import { User, type IUser } from './user.model';

// "extends BaseRepository" = this class already knows findById, create, updateById, deleteById.
// Here we only add what is special about users.
export class UserRepository extends BaseRepository<IUser> {
  constructor() {
    super(User); // tell the parent class which model to use
  }

  findByEmail(email: string) {
    return this.model.findOne({ email });
  }

  // The password is hidden by default, so login must ask for it with "+password".
  findByEmailWithPassword(email: string) {
    return this.model.findOne({ email }).select('+password');
  }
}
