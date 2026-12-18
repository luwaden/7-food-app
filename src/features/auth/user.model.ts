import { InferSchemaType, Schema, model } from 'mongoose';

// A schema describes what a user looks like inside MongoDB.
const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true }, // trim removes extra spaces
    email: { type: String, required: true, unique: true, lowercase: true, trim: true }, // unique: no two users share an email
    password: { type: String, required: true, select: false }, // select:false = hidden unless we ask for it
    role: { type: String, enum: ['customer', 'seller', 'admin'], default: 'customer' }, // only these values are allowed
  },
  {
    timestamps: true, // MongoDB adds createdAt and updatedAt for us
    toJSON: {
      // When a user is sent as JSON, remove the password and the internal __v field.
      transform: (_doc, user: any) => {
        delete user.password;
        delete user.__v;
        return user;
      },
    },
  },
);

// TypeScript gets the shape of a user from the schema, so we do not write it twice.
export type IUser = InferSchemaType<typeof userSchema>;

export const User = model<IUser>('User', userSchema);
