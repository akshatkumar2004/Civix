// Read-only: check whether any complaint references the images currently
// present in the civix/complaints Cloudinary folder. Determines if the
// remaining images are test-related or unrelated. Deletes nothing.
import 'dotenv/config';
import mongoose from 'mongoose';
import { Complaint } from '../models/Complaint.js';
import { connectDB, disconnectDB } from '../config/db.js';

const PIDS = ['civix/complaints/k3qdl1mnqtlemz7ymlnu', 'civix/complaints/kyowwunckworox9apc1b'];

async function main() {
  await connectDB(process.env.MONGODB_URI);
  for (const pid of PIDS) {
    const refs = await Complaint.find({ 'images.publicId': pid }).select('trackingId title status reporter');
    console.log(`publicId=${pid}`);
    if (refs.length === 0) {
      console.log('  -> referenced by NO complaint (orphan)');
    } else {
      for (const c of refs) {
        console.log(`  -> referenced by trackingId=${c.trackingId} title="${c.title}" status=${c.status} reporter=${c.reporter}`);
      }
    }
  }
  await disconnectDB();
  console.log('\nDone. Nothing deleted.');
}

main().catch((err) => {
  console.error('Error:', err?.message || err);
  process.exit(1);
});
