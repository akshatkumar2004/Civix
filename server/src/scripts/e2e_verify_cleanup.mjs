// Read-only verification that all dedicated phase-3 E2E records are cleaned up.
// Checks for any leftover test citizens, test complaints, test votes and test
// notifications. Deletes nothing. Prints no credentials.
import 'dotenv/config';
import mongoose from 'mongoose';
import { Complaint } from '../models/Complaint.js';
import { User } from '../models/User.js';
import { Vote } from '../models/Vote.js';
import { AdminNotification } from '../models/AdminNotification.js';
import { connectDB, disconnectDB } from '../config/db.js';

const EMAIL_SUFFIX = '@civix.test';
const TEST_MARKERS = ['civix-e2e', 'civix test', 'e2e water'];

async function main() {
  await connectDB(process.env.MONGODB_URI);

  // 1) Test citizens
  const testUsers = await User.find({ email: new RegExp(`${EMAIL_SUFFIX}$`) });
  console.log(`CHECK  test citizen accounts remaining: ${testUsers.length}`);

  // 2) Test complaints (by title marker or reporter being a test user)
  const testUserIds = testUsers.map((u) => u._id);
  const whereComplaint = {
    $or: [
      { title: { $in: TEST_MARKERS } },
      { description: { $in: TEST_MARKERS } },
      ...(testUserIds.length ? [{ reporter: { $in: testUserIds } }] : []),
    ],
  };
  const testComplaints = await Complaint.find(whereComplaint);
  console.log(`CHECK  test complaints remaining: ${testComplaints.length}`);

  // 3) Votes left by test users (directly or on test complaints)
  const testComplaintIds = testComplaints.map((c) => c._id);
  const voteWhere = {
    $or: [
      ...(testUserIds.length ? [{ user: { $in: testUserIds } }] : []),
      ...(testComplaintIds.length ? [{ complaint: { $in: testComplaintIds } }] : []),
    ],
  };
  const testVotes = await Vote.find(voteWhere);
  console.log(`CHECK  test votes remaining: ${testVotes.length}`);

  // 4) Notifications for test complaints
  const testNotifications = await AdminNotification.find({
    complaint: { $in: testComplaintIds },
  });
  console.log(`CHECK  test notifications remaining: ${testNotifications.length}`);

  const ok =
    testUsers.length === 0 &&
    testComplaints.length === 0 &&
    testVotes.length === 0 &&
    testNotifications.length === 0;

  console.log(ok ? '\nVERIFIED  all dedicated test records cleaned up.' : '\nFAIL  leftover dedicated test records found.');

  await disconnectDB();
}

main().catch((err) => {
  console.error('Verify error:', err?.message || err);
  process.exit(1);
});
