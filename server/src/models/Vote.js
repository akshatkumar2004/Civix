import mongoose from 'mongoose';

/**
 * Community verification vote. A citizen casts at most one `confirm` and one
 * `support` vote per complaint. The compound unique index `{ complaint, user,
 * type }` enforces no-duplicate / one-of-each at the database level, even
 * under concurrent requests.
 */
const voteSchema = new mongoose.Schema(
  {
    complaint: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      required: true,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    type: {
      type: String,
      enum: ['confirm', 'support'],
      required: true,
    },
  },
  { timestamps: true }
);

voteSchema.index({ complaint: 1, user: 1, type: 1 }, { unique: true });
voteSchema.index({ complaint: 1, createdAt: -1 });

export const Vote =
  mongoose.models.Vote || mongoose.model('Vote', voteSchema);
