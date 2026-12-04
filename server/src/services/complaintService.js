import { Complaint } from '../models/Complaint.js';
import { AppError } from '../utils/AppError.js';
import { generateTrackingId } from '../utils/trackingId.js';
import { cleanupUploadedImages, uploadImage } from './cloudinaryService.js';

const TRACKING_ID_ATTEMPTS = 5;

function buildLocation(payload) {
  if (payload.lat === undefined && payload.lng === undefined) {
    return undefined;
  }
  return {
    type: 'Point',
    coordinates: [payload.lng, payload.lat],
  };
}

async function generateUniqueTrackingId() {
  for (let attempt = 0; attempt < TRACKING_ID_ATTEMPTS; attempt += 1) {
    const trackingId = generateTrackingId();
    const existing = await Complaint.exists({ trackingId });
    if (!existing) {
      return trackingId;
    }
  }
  throw new AppError('Could not generate a unique tracking ID', 500);
}

/**
 * Create a complaint, upload images to Cloudinary, and atomically transition
 * `submitted -> community_review` so both audit entries are recorded.
 */
export async function createComplaint({ user, payload, files = [] }) {
  const userId = user._id;
  const role = user.role;
  const uploadedImages = [];

  // Upload images first; on partial failure clean up successes before throwing.
  try {
    for (const file of files) {
      uploadedImages.push(await uploadImage(file));
    }
  } catch (error) {
    await cleanupUploadedImages(uploadedImages);
    throw new AppError('Failed to upload one or more images', 500);
  }

  let complaint;
  try {
    const location = buildLocation(payload);

    // Create the complaint directly in `community_review` with BOTH audit
    // entries (`submitted` then `community_review`) recorded in a single,
    // atomic insert. This preserves the full audit trail while guaranteeing
    // the transition cannot be split across two non-atomic operations.
    for (let attempt = 0; attempt < TRACKING_ID_ATTEMPTS; attempt += 1) {
      const trackingId = await generateUniqueTrackingId();
      const now = new Date();

      const createPayload = {
        trackingId,
        title: payload.title,
        description: payload.description,
        category: payload.category,
        manualAddress: payload.manualAddress,
        images: uploadedImages,
        reporter: userId,
        status: 'community_review',
        statusHistory: [
          {
            fromStatus: null,
            toStatus: 'submitted',
            changedBy: userId,
            actorRole: role,
            changedAt: now,
          },
          {
            fromStatus: 'submitted',
            toStatus: 'community_review',
            changedBy: userId,
            actorRole: role,
            changedAt: now,
          },
        ],
      };
      if (location) {
        createPayload.location = location;
      }

      try {
        complaint = await Complaint.create(createPayload);
        break;
      } catch (error) {
        // A unique-index (E11000) collision on `trackingId` can happen when two
        // concurrent requests generate the same ID; retry with a fresh ID.
        if (error?.code === 11000 && attempt < TRACKING_ID_ATTEMPTS - 1) {
          continue;
        }
        throw error;
      }
    }
  } catch (error) {
    if (uploadedImages.length > 0) {
      await cleanupUploadedImages(uploadedImages);
    }
    throw error;
  }

  return complaint;
}

export async function listMyComplaints(userId, query = {}) {
  return listComplaints({ ...query, reporter: userId, page: query.page ?? 1, limit: query.limit ?? 8 });
}

export async function listComplaints(query) {
  const {
    page,
    limit,
    status,
    category,
    search,
    trackingId,
    reporter,
    sort,
  } = query;

  const filter = {};

  if (status) filter.status = status;
  if (category) filter.category = category;
  if (reporter) filter.reporter = reporter;
  if (trackingId) filter.trackingId = trackingId;

  if (search) {
    filter.$text = { $search: search };
  }

  const sortOptions = {
    recent: { createdAt: -1 },
    confirm: { confirmCount: -1, createdAt: -1 },
    support: { supportCount: -1, createdAt: -1 },
  }[sort];

  const [total, complaints] = await Promise.all([
    Complaint.countDocuments(filter),
    Complaint.find(filter)
      .sort(sortOptions)
      .skip((page - 1) * limit)
      .limit(limit),
  ]);

  return {
    items: complaints,
    meta: { page, limit, total },
  };
}

export async function getComplaintByTrackingId(trackingId) {
  const normalized = trackingId.trim().toUpperCase();
  const complaint = await Complaint.findOne({
    trackingId: normalized,
  });

  if (!complaint) {
    throw new AppError('Complaint not found', 404);
  }

  return complaint;
}

export async function getComplaintById(id) {
  const complaint = await Complaint.findById(id);

  if (!complaint) {
    throw new AppError('Complaint not found', 404);
  }

  return complaint;
}

/**
 * Community feed: only `community_review` complaints appear as open voting
 * issues. Filters by category, locality/address search, and optional GPS
 * proximity (radius). Sorted by newest or popularity.
 */
export async function listCommunityFeed(query = {}) {
  const {
    page = 1,
    limit = 12,
    category,
    search,
    lat,
    lng,
    radiusMeters = 1000,
    sort = 'recent',
  } = query;

  const filter = { status: 'community_review' };

  if (category) {
    filter.category = category;
  }

  if (search) {
    const term = search.trim();
    if (term) {
      filter.$or = [
        { manualAddress: { $regex: term, $options: 'i' } },
        { title: { $regex: term, $options: 'i' } },
        { description: { $regex: term, $options: 'i' } },
      ];
    }
  }

  const hasGeo = lat !== undefined && lng !== undefined;
  const point = { type: 'Point', coordinates: [lng, lat] };

  // Items use `$near` (returns sorted by distance). The total count cannot use
  // `$near` (it requires ordering), so we count with the equivalent radius-ish
  // `$geoWithin` / `$centerSphere` (radius in radians) instead.
  const earthRadiusMeters = 6378137;
  const radiusRadians = radiusMeters / earthRadiusMeters;

  const itemsFilter = { ...filter };
  const countFilter = { ...filter };

  if (hasGeo) {
    itemsFilter.location = { $near: { $geometry: point, $maxDistance: radiusMeters } };
    countFilter.location = {
      $geoWithin: { $centerSphere: [[lng, lat], radiusRadians] },
    };
  }

  // MongoDB forbids combining `$near` with an explicit sort (it does its own
  // distance ordering). Only apply a sort for non-geospatial feed requests.
  const sortOptions =
    sort === 'popularity'
      ? { confirmCount: -1, supportCount: -1, createdAt: -1 }
      : { createdAt: -1 };

  let q = Complaint.find(itemsFilter);
  if (!hasGeo) {
    q = q.sort(sortOptions);
  }
  q = q.skip((page - 1) * limit).limit(limit);

  const [total, complaints] = await Promise.all([
    Complaint.countDocuments(countFilter),
    q,
  ]);

  return {
    items: complaints,
    meta: { page, limit, total },
  };
}

export async function getNearbyComplaints({ lat, lng, radiusMeters }) {
  const complaints = await Complaint.find({
    location: {
      $near: {
        $geometry: {
          type: 'Point',
          coordinates: [lng, lat],
        },
        $maxDistance: radiusMeters,
      },
    },
  }).sort({ createdAt: -1 });

  return complaints;
}
