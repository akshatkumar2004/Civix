import { v2 as cloudinary } from 'cloudinary';
import { env } from './env.js';

export const CLOUDINARY_FOLDER = 'civix/complaints';

let configured = false;

/**
 * Lazily configure the Cloudinary SDK from environment variables.
 * Configuration only runs when all credentials are present, so the module
 * can be safely imported in test environments without real credentials.
 */
export function configureCloudinary() {
  if (configured) {
    return cloudinary;
  }

  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = env;
  if (CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET) {
    cloudinary.config({
      cloud_name: CLOUDINARY_CLOUD_NAME,
      api_key: CLOUDINARY_API_KEY,
      api_secret: CLOUDINARY_API_SECRET,
    });
    configured = true;
  }

  return cloudinary;
}

export { cloudinary };
