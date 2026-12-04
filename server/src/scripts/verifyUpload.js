/**
 * Safe real-upload verification for Phase 2 (run: `node src/scripts/verifyUpload.js`).
 *
 * - Generates a tiny 1x1 PNG in memory (no test image file is written to disk).
 * - Uploads it through the real `uploadImage` service function.
 * - Confirms the returned `url` and `publicId`.
 * - Immediately deletes it via `deleteImage` so nothing is left on the account.
 * - NEVER prints or exposes Cloudinary credential values.
 */
import 'dotenv/config';
import { configureCloudinary } from '../config/cloudinary.js';
import { deleteImage, uploadImage } from '../services/cloudinaryService.js';

configureCloudinary();

// Minimal valid 1x1 PNG.
const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/pLvAAAAAElFTkSuQmCC',
  'base64'
);

const file = { buffer: PNG_1X1, originalname: 'probe.png' };

try {
  const { url, publicId } = await uploadImage(file);
  console.log('UPLOAD_OK secure_url_present=' + Boolean(url));
  console.log('UPLOAD_OK public_id_present=' + Boolean(publicId));
  console.log('UPLOAD_OK url_host=res.cloudinary.com (' + (url && url.includes('res.cloudinary.com')) + ')');

  await deleteImage(publicId);
  console.log('DELETE_OK public_id_removed=true');
  process.exit(0);
} catch (error) {
  console.error('UPLOAD_OR_DELETE_FAILED: ' + (error.message || error));
  process.exit(1);
}
