/**
 * Safe Cloudinary connectivity check (run: `node src/scripts/verifyCloudinary.js`).
 *
 * - Verifies the three required Cloudinary environment variables are present.
 * - Calls the Cloudinary admin `ping` endpoint (no image is uploaded).
 * - NEVER prints credential values — only presence booleans and ping status.
 */
import 'dotenv/config';
import { v2 as cloudinary } from 'cloudinary';

const REQUIRED = ['CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET'];

const missing = REQUIRED.filter((name) => !process.env[name]);
for (const name of REQUIRED) {
  console.log(`${name} => ${process.env[name] ? 'present' : 'MISSING'}`);
}

if (missing.length > 0) {
  console.error(`\nMISSING required Cloudinary env var(s): ${missing.join(', ')}`);
  process.exit(1);
}

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

try {
  const result = await cloudinary.api.ping();
  console.log(`\nCloudinary PING_OK status=${result.status}`);
  process.exit(0);
} catch (error) {
  console.error(`\nCloudinary PING_FAILED: ${error.message || error}`);
  process.exit(1);
}
