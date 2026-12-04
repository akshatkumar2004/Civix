// Cleanup for the dedicated Civix E2E test.
// Deletes ONLY records created by e2e_complaint.mjs:
//   - the complaint with the exact trackingId created by the test
//   - its Cloudinary image(s)
//   - the two citizen accounts registered with the `@civix.test` suffix
// Never touches any other records. Prints no credentials.
import 'dotenv/config';
import mongoose from 'mongoose';
import { Complaint } from '../models/Complaint.js';
import { User } from '../models/User.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { deleteImage } from '../services/cloudinaryService.js';

const TRACKING_ID = process.env.E2E_TRACKING_ID;
const EMAIL_SUFFIX = '@civix.test';

async function main() {
  if (!TRACKING_ID) {
    console.error('FAIL  E2E_TRACKING_ID not provided');
    process.exit(1);
  }
  await connectDB(process.env.MONGODB_URI);

  // 1) Complaint + its images
  const complaint = await Complaint.findOne({ trackingId: TRACKING_ID });
  if (complaint) {
    const publicIds = (complaint.images || []).map((i) => i.publicId);
    await Complaint.deleteOne({ _id: complaint._id });
    console.log(`OK  deleted complaint ${TRACKING_ID} (${complaint._id})`);
    for (const pid of publicIds) {
      await deleteImage(pid);
      console.log(`OK  deleted Cloudinary image ${pid}`);
    }
  } else {
    console.log(`SKIP  complaint ${TRACKING_ID} already gone`);
  }

  // 2) Only the dedicated test citizen accounts
  const deletedUsers = await User.deleteMany({ email: new RegExp(`${EMAIL_SUFFIX}$`) });
  console.log(`OK  deleted ${deletedUsers.deletedCount} test citizen account(s)`);

  await disconnectDB();
  console.log('\nCleanup complete.');
}

main().catch((err) => {
  console.error('Cleanup error:', err?.message || err);
  process.exit(1);
});
