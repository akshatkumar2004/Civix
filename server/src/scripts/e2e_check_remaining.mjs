// Read-only audit: report any remaining dedicated E2E test records.
// Finds ONLY records created by e2e_complaint.mjs:
//   - complaints with a trackingId matching the test run(s)
//   - users registered with the `@civix.test` suffix and their images
// Prints no credentials. Does not delete anything.
import 'dotenv/config';
import mongoose from 'mongoose';
import { Complaint } from '../models/Complaint.js';
import { User } from '../models/User.js';
import { connectDB, disconnectDB } from '../config/db.js';

const EMAIL_SUFFIX = '@civix.test';

async function main() {
  await connectDB(process.env.MONGODB_URI);

  // Dedicated test citizen accounts
  const testUsers = await User.find({ email: new RegExp(`${EMAIL_SUFFIX}$`) }).select('email name role createdAt');
  console.log(`Test citizen accounts found: ${testUsers.length}`);
  for (const u of testUsers) {
    console.log(`  - ${u.email.includes('@') ? u.email.split('@')[0] + '@*** (suffix matches)' : ''} (id=${u._id}, role=${u.role})`);
  }

  // Complaints created by the E2E test (title marker + any with those reporters)
  const reporterIds = testUsers.map((u) => u._id);
  const testComplaints = await Complaint.find({
    $or: [
      { title: /Water leakage near main junction/i },
      { reporter: { $in: reporterIds } },
    ],
  }).select('trackingId status images reporter createdAt');
  console.log(`Test complaints found: ${testComplaints.length}`);
  for (const c of testComplaints) {
    const imgs = (c.images || []).map((i) => i.publicId);
    console.log(`  - trackingId=${c.trackingId} status=${c.status} reporter=${c.reporter} images=${imgs.join(',') || '(none)'}`);
  }

  await disconnectDB();
  console.log('\nAudit complete. Nothing was deleted.');
}

main().catch((err) => {
  console.error('Audit error:', err?.message || err);
  process.exit(1);
});
