// Read-only Cloudinary audit: list resources in the civix/complaints folder.
// Reports public_ids only. Deletes nothing. Prints no credentials.
import 'dotenv/config';
import { v2 as cloudinary } from 'cloudinary';
import { configureCloudinary } from '../config/cloudinary.js';

async function main() {
  configureCloudinary();
  const { resources } = await cloudinary.api.resources({
    type: 'upload',
    prefix: 'civix/complaints/',
    max_results: 100,
  });
  console.log(`Resources in civix/complaints/: ${resources.length}`);
  for (const r of resources) {
    console.log(`  - ${r.public_id}`);
  }
  console.log('\nCloudinary audit complete. Nothing was deleted.');
}

main().catch((err) => {
  console.error('Cloudinary audit error:', err?.message || err);
  process.exit(1);
});
