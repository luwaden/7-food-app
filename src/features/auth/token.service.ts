import { createHash, randomBytes } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { AppError } from '../../shared/AppError';
import type { RefreshTokenRepository } from './refreshToken.repository';

export type TokenUser = { id: string; role: string };

// TWO tokens, two jobs:
//
//  ACCESS token  (JWT, lives 15 minutes): sent with EVERY request. The server checks its
//                signature and trusts it WITHOUT asking the database. Fast. But we cannot take
//                it back, so it must be short-lived.
//
//  REFRESH token (random text, lives 7 days): used ONLY to get a new access token.
//                We store a hash of it in the database, so we CAN take it back (logout).
//
// Analogy: the access token is a day pass to a building; the refresh token is the ID card at
// reception where you get a new day pass. Lose the day pass? It expires today anyway.
export class TokenService {
  constructor(private refreshTokens: RefreshTokenRepository) {}

  // Scramble a token. We store only this scrambled version, never the real token.
  private static hash(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  // Make BOTH tokens for a user.
  async issueTokens(user: TokenUser) {
    // 1. The access token: a signed JWT that says who you are and your role.
    const accessToken = jwt.sign({ id: user.id, role: user.role }, env.JWT_ACCESS_SECRET, {
      expiresIn: env.ACCESS_TOKEN_MINUTES * 60, // seconds
    });

    // 2. The refresh token: 48 random bytes, nobody can guess it.
    const refreshToken = randomBytes(48).toString('base64url');
    const expiresAt = new Date(Date.now() + env.REFRESH_TOKEN_DAYS * 24 * 60 * 60 * 1000);
    await this.refreshTokens.create({ user: user.id, tokenHash: TokenService.hash(refreshToken), expiresAt });

    return { accessToken, refreshToken };
  }

  // Check an access token. "static" = we can call it without creating a TokenService.
  static verifyAccessToken(token: string): TokenUser {
    try {
      const payload = jwt.verify(token, env.JWT_ACCESS_SECRET) as TokenUser; // checks signature AND expiry
      return { id: payload.id, role: payload.role };
    } catch {
      throw new AppError('Invalid or expired token', 401);
    }
  }

  // Trade a refresh token for the id of its owner. The token is used up (deleted) in the process.
  async useRefreshToken(refreshToken: string): Promise<string> {
    const record = await this.refreshTokens.consume(TokenService.hash(refreshToken));
    if (!record) {
      throw new AppError('Invalid or expired refresh token', 401);
    }
    return String(record.user);
  }

  // Logout: delete the refresh token so it can never be used again.
  async revokeRefreshToken(refreshToken: string): Promise<void> {
    await this.refreshTokens.deleteByHash(TokenService.hash(refreshToken));
  }
}
