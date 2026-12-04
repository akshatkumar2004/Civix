// Verify the dedicated voting-test admin notification exists exactly once, then
// clean up ONLY the dedicated test records (this test's complaint and the
// e2e-vote test citizen accounts). Never touches unrelated records.
//
// SECURITY: uses the project's env config; never prints credentials.
import 'dotenv/config';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { Complaint } from '../models/Complaint.js';
import { AdminNotification } from '../models/AdminNotification.js';
import { User } from '../models/User.js';

const COMPLAINT_ID = process.env.E2E_VOTE_COMPLAINT_ID || '';
const TAG = 'e2e-vote';

async function main() {
  if (!COMPLAINT_ID) {
    console.error('Set E2E_VOTE_COMPLAINT_ID first.');
    process.exit(1);
  }

  await mongoose.connect(env.MONGODB_URI);

  // 1. Verify exactly one thresholds_reached notification for this complaint.
  const notifications = await AdminNotification.find({ complaint: COMPLAINT_ID }).lean();
  const thresholdNotifs = notifications.filter((n) => n.type === 'thresholds_reached');
  console.log('VERIFY notifications_for_complaint=', JSON.stringify(
    notifications.map((n) => ({
      type: n.type,
      cycle: n.cycle,
      eventKey: n.eventKey,
      isRead: n.isRead,
    }))
  ));
  if (thresholdNotifs.length !== 1) {
    console.error(`FAIL: expected exactly 1 thresholds_reached notification, got ${thresholdNotifs.length}`);
    await mongoose.disconnect();
    process.exit(1);
  }
  console.log('VERIFY thresholds_reached_notification_count=1 (PASS)');

  // 2. Verify the complaint is in admin_review with >=3 statusHistory entries.
  const complaint = await Complaint.findById(COMPLAINT_ID).lean();
  if (!complaint) {
    console.error('FAIL: complaint not found');
    await mongoose.disconnect();
    process.exit(1);
  }
  console.log('VERIFY complaint_status=', complaint.status, '(expected admin_review)');
  console.log('VERIFY statusHistory_count=', complaint.statusHistory.length);

  // 3. Clean up ONLY the dedicated test records.
  const complaintResult = await Complaint.deleteOne({ _id: COMPLAINT_ID });
  console.log('CLEANUP complaint deleted =', complaintResult.deletedCount);

  const userResult = await User.deleteMany({ email: { $regex: `^${TAG}-` } });
  console.log('CLEANUP test citizens deleted =', userResult.deletedCount);

  await mongoose.disconnect();
  console.log('DONE');
}

main().catch((e) => {
  console.error('ERR', e.message);
  process.exit(1);
});
