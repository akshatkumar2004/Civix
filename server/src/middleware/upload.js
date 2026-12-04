import multer from 'multer';
import path from 'node:path';
import { AppError } from '../utils/AppError.js';

export const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/png', 'image/webp'];
export const ALLOWED_IMAGE_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.webp'];
export const MAX_COMPLAINT_IMAGES = 3;
export const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024; // 5MB

const storage = multer.memoryStorage();

const fileFilter = (_req, file, cb) => {
  const mime = file.mimetype.toLowerCase();
  const ext = path.extname(file.originalname || '').toLowerCase();

  if (!ALLOWED_IMAGE_MIMES.includes(mime)) {
    return cb(
      new AppError('Only JPEG, PNG, or WEBP images are allowed', 400)
    );
  }

  if (!ALLOWED_IMAGE_EXTENSIONS.includes(ext)) {
    return cb(
      new AppError('Only JPEG, PNG, or WEBP images are allowed', 400)
    );
  }

  return cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_IMAGE_SIZE_BYTES,
    files: MAX_COMPLAINT_IMAGES,
  },
});

export const uploadComplaintImages = upload.array('images', MAX_COMPLAINT_IMAGES);

export const uploadEvidenceImages = upload.array('images', MAX_COMPLAINT_IMAGES);

export { MAX_COMPLAINT_IMAGES as MAX_IMAGES, MAX_IMAGE_SIZE_BYTES as MAX_IMAGE_SIZE };
