import mongoose from 'mongoose';

export const COMPLAINT_CATEGORIES = [
  'water',
  'electricity',
  'roads',
  'garbage',
  'drainage',
  'streetlights',
  'other',
];

export const COMPLAINT_STATUSES = [
  'submitted',
  'community_review',
  'admin_review',
  'escalated',
  'in_progress',
  'awaiting_resolution_verification',
  'resolved',
  'rejected',
  'reopened',
];

const imageSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: true,
      trim: true,
    },
    publicId: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: false }
);

const statusHistoryEntrySchema = new mongoose.Schema(
  {
    fromStatus: {
      type: String,
      enum: [null, ...COMPLAINT_STATUSES],
      default: null,
    },
    toStatus: {
      type: String,
      enum: COMPLAINT_STATUSES,
      required: true,
    },
    changedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    actorRole: {
      type: String,
      enum: ['system', 'admin', 'citizen'],
      required: true,
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    changedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const escalationEntrySchema = new mongoose.Schema(
  {
    authorityName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    department: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    contact: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    officialReferenceNumber: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    xPostUrl: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    escalatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    escalatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const resolutionSummarySchema = new mongoose.Schema(
  {
    confirmedResolvedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    flaggedUnresolvedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { _id: false }
);

const resolutionReportSchema = new mongoose.Schema(
  {
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000,
    },
    workCompletedAt: {
      type: Date,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    evidenceImages: {
      type: [imageSchema],
      default: [],
    },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    submittedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const resolutionHistoryEntrySchema = new mongoose.Schema(
  {
    cycle: {
      type: Number,
      required: true,
      min: 1,
    },
    confirmedResolvedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    flaggedUnresolvedCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    outcome: {
      type: String,
      enum: ['resolved', 'reopened'],
      required: true,
    },
    decidedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 500,
    },
    decidedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { _id: false }
);

const complaintSchema = new mongoose.Schema(
  {
    trackingId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      immutable: true,
    },
    title: {
      type: String,
      required: [true, 'Title is required'],
      trim: true,
      minlength: [5, 'Title must be at least 5 characters'],
      maxlength: [120, 'Title cannot exceed 120 characters'],
    },
    description: {
      type: String,
      required: [true, 'Description is required'],
      trim: true,
      minlength: [10, 'Description must be at least 10 characters'],
      maxlength: [2000, 'Description cannot exceed 2000 characters'],
    },
    category: {
      type: String,
      required: [true, 'Category is required'],
      enum: {
        values: COMPLAINT_CATEGORIES,
        message: 'Category is invalid',
      },
    },
    status: {
      type: String,
      enum: {
        values: COMPLAINT_STATUSES,
        message: 'Status is invalid',
      },
      default: 'submitted',
    },
    manualAddress: {
      type: String,
      required: [true, 'Manual address is required'],
      trim: true,
      minlength: [5, 'Address must be at least 5 characters'],
      maxlength: [300, 'Address cannot exceed 300 characters'],
    },
    location: {
      type: {
        type: String,
        enum: ['Point'],
      },
      coordinates: {
        type: [Number],
      },
    },
    images: {
      type: [imageSchema],
      default: [],
      validate: {
        validator: (value) => value.length <= 3,
        message: 'A complaint can have at most 3 photos',
      },
    },
    reporter: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Reporter is required'],
    },
    confirmCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    supportCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    thresholdsReachedAt: {
      type: Date,
    },
    commentCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    verificationCycle: {
      type: Number,
      default: 1,
      min: 1,
    },
    resolutionSummary: {
      type: resolutionSummarySchema,
      default: () => ({}),
    },
    resolutionHistory: {
      type: [resolutionHistoryEntrySchema],
      default: [],
    },
    currentEscalation: {
      type: escalationEntrySchema,
      default: null,
    },
    currentResolutionReport: {
      type: resolutionReportSchema,
      default: null,
    },
    escalationHistory: {
      type: [escalationEntrySchema],
      default: [],
    },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: [],
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.__v;
        if (ret.location && Object.keys(ret.location).length === 0) {
          delete ret.location;
        }
        return ret;
      },
    },
    toObject: {
      transform(_doc, ret) {
        delete ret.__v;
        if (ret.location && Object.keys(ret.location).length === 0) {
          delete ret.location;
        }
        return ret;
      },
    },
  }
);

complaintSchema.index({ location: '2dsphere' }, { sparse: true });
complaintSchema.index({ status: 1, category: 1, createdAt: -1 });
complaintSchema.index({ reporter: 1, createdAt: -1 });
complaintSchema.index({
  trackingId: 'text',
  title: 'text',
  description: 'text',
  manualAddress: 'text',
});

export const Complaint =
  mongoose.models.Complaint || mongoose.model('Complaint', complaintSchema);
