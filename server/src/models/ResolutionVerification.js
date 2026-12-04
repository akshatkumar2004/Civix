import mongoose from 'mongoose';

/**
 * Citizen resolution verification response. A citizen may respond at most once
 * per complaint per verification cycle. The compound unique index
 * `{ complaint, user, verificationCycle }` prevents duplicate responses (and
 * races) at the database level, while `verificationCycle` keeps responses from
 * different cycles distinct — preserving all previous cycles.
 */
const resolutionVerificationSchema = new mongoose.Schema(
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
    verificationCycle: {
      type: Number,
      required: true,
      min: 1,
    },
    decision: {
      type: String,
      enum: ['confirm_resolved', 'flag_unresolved'],
      required: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: '',
    },
    evidenceImages: {
      type: [
        {
          url: { type: String, required: true, trim: true },
          publicId: { type: String, required: true, trim: true },
        },
      ],
      default: [],
    },
  },
  { timestamps: true }
);

resolutionVerificationSchema.index(
  { complaint: 1, user: 1, verificationCycle: 1 },
  { unique: true }
);
resolutionVerificationSchema.index({ complaint: 1, verificationCycle: 1 });

export const ResolutionVerification =
  mongoose.models.ResolutionVerification ||
  mongoose.model('ResolutionVerification', resolutionVerificationSchema);
