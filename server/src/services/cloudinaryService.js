import {
  cloudinary,
  CLOUDINARY_FOLDER,
  configureCloudinary,
} from '../config/cloudinary.js';

// Configure the Cloudinary SDK with credentials from the environment. This is
// a no-op in test environments (no credentials) where Cloudinary is mocked.
configureCloudinary();

/**
 * Upload a single image buffer to Cloudinary.
 * @param {{ buffer: Buffer, originalname: string }} file - multer memory file
 * @returns {Promise<{ url: string, publicId: string }>}
 */
export function uploadImage(file) {
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: CLOUDINARY_FOLDER,
        resource_type: 'image',
      },
      (error, result) => {
        if (error) {
          reject(error);
          return;
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
        });
      }
    );

    stream.on('error', reject);
    stream.end(file.buffer);
  });
}

/**
 * Delete an image from Cloudinary by its public id. Used for orphan cleanup
 * when a complaint cannot be persisted after upload.
 * @param {string} publicId
 * @returns {Promise<void>}
 */
export async function deleteImage(publicId) {
  if (!publicId) {
    return;
  }
  await cloudinary.uploader.destroy(publicId);
}

/**
 * Best-effort cleanup of a set of already-uploaded images.
 * @param {Array<{ publicId: string }>} images
 */
export async function cleanupUploadedImages(images) {
  await Promise.allSettled(images.map((image) => deleteImage(image.publicId)));
}
