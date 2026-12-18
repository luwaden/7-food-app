import { InferSchemaType, Schema, model } from 'mongoose';

// We keep a record of every refresh token we hand out (as a HASH, never the real token).
const refreshTokenSchema = new Schema({
  user: { type: Schema.Types.ObjectId, ref: 'User', required: true }, // whose token is it?
  tokenHash: { type: String, required: true, unique: true }, // the scrambled version of the token
  expiresAt: { type: Date, required: true }, // when it stops working
});

// A "TTL index": MongoDB deletes each record BY ITSELF when expiresAt has passed.
// Like a sticky note that shreds itself. No cleanup code needed.
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type IRefreshToken = InferSchemaType<typeof refreshTokenSchema>;
export const RefreshToken = model<IRefreshToken>('RefreshToken', refreshTokenSchema);
