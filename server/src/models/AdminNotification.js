import mongoose from 'mongoose';

export const ADMIN_NOTIFICATION_TYPES = [
  'thresholds_reached',
  'resolution_ready',
  'resolution_disputed',
];

/**
 * Idempotent admin notification. The unique `eventKey` (and the compound index
 * `{ complaint, type, cycle }`) guarantee each threshold can only ever produce
 * one notification, even when triggered concurrently.
 */
const adminNotificationSchema = new mongoose.Schema(
  {
    complaint: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      required: true,
    },
    trackingId: {
      type: String,
      required: true,
      trim: true,
    },
    type: {
      type: String,
      enum: ADMIN_NOTIFICATION_TYPES,
      required: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    message: {
      type: String,
      required: true,
      trim: true,
    },
    cycle: {
      type: Number,
      default: 0,
      min: 0,
    },
    eventKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    readBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

adminNotificationSchema.index({ complaint: 1, type: 1, cycle: 1 }, { unique: true });
adminNotificationSchema.index({ isRead: 1, createdAt: -1 });

export const AdminNotification =
  mongoose.models.AdminNotification ||
  mongoose.model('AdminNotification', adminNotificationSchema);
