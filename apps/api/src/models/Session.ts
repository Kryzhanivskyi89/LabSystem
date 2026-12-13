import mongoose, { Schema } from 'mongoose';
const schema = new Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, required: true, ref: 'User', index: true },
    authVersion: { type: Number, required: true },
    expiresAt: { type: Date, required: true, index: { expires: 0 } },
  },
  { timestamps: true, strict: 'throw' },
);
export const Session = mongoose.model('Session', schema);
