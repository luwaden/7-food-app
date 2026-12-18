import { BaseRepository } from '../../shared/BaseRepository';
import { RefreshToken, type IRefreshToken } from './refreshToken.model';

export class RefreshTokenRepository extends BaseRepository<IRefreshToken> {
  constructor() {
    super(RefreshToken);
  }

  // Find the record AND delete it in one step.
  // This is what makes a refresh token work only ONCE.
  consume(tokenHash: string) {
    return this.model.findOneAndDelete({ tokenHash, expiresAt: { $gt: new Date() } });
  }

  deleteByHash(tokenHash: string) {
    return this.model.deleteOne({ tokenHash });
  }
}
