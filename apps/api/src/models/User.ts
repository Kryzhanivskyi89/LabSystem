import mongoose, { Schema } from 'mongoose';
import { roles } from '@lab/contracts';
const schema = new Schema(
  {
    login: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
      match: /^[a-z0-9_]{3,32}$/,
    },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, enum: [...roles], required: true },
    isActive: { type: Boolean, required: true, default: true },
    authVersion: { type: Number, required: true, default: 0 },
  },
  { timestamps: true, strict: 'throw' },
);
export const User = mongoose.model('User', schema);
