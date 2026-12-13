import mongoose, { Schema } from 'mongoose';
const schema = new Schema(
  {
    key: { type: String, required: true, unique: true },
    count: { type: Number, required: true },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { strict: 'throw' },
);
export const LoginAttempt = mongoose.model('LoginAttempt', schema);
