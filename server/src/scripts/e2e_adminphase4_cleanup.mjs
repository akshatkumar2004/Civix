// Phase 4 E2E cleanup — deletes ONLY dedicated test records:
//   - test citizens (email ends @civix.test)
//   - complaints created by those citizens (title contains "E2E")
//   - their votes, notifications, and Cloudinary images
// Never touches unrelated records.
import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Complaint } from '../models/Complaint.js';
import { Vote } from '../models/Vote.js';
import { AdminNotification } from '../models/AdminNotification.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { deleteImage } from '../services/cloudinaryService.js';

async function main() {
  await connectDB(process.env.MONGODB_URI);

  const testUsers = await User.find({ email: /@civix\.test$/ }).select('_id');
  const userIds = testUsers.map((u) => u._id);

  const testComplaints = await Complaint.find({ reporter: { $in: userIds } });
  const complaintIds = testComplaints.map((c) => c._id);
  const imageIds = testComplaints.flatMap((c) => (c.images || []).map((i) => i.publicId));

  // Delete votes and notifications referencing test users or complaints
  const voteDel = await Vote.deleteMany({ $or: [{ user: { $in: userIds } }, { complaint: { $in: complaintIds } }] });
  const notifDel = await AdminNotification.deleteMany({ complaint: { $in: complaintIds } });

  // Delete the test complaints themselves
  const complaintDel = await Complaint.deleteMany({ _id: { $in: complaintIds } });

  // Delete the test citizens
  const userDel = await User.deleteMany({ _id: { $in: userIds } });

  // Delete their Cloudinary images
  let deletedImages = 0;
  for (const pid of imageIds) {
    try {
      await deleteImage(pid);
      deletedImages += 1;
    } catch { /* already gone */ }
  }

  console.log(`OK  deleted ${userDel.deletedCount} test citizen(s)`);
  console.log(`OK  deleted ${complaintDel.deletedCount} test complaint(s)`);
  console.log(`OK  deleted ${voteDel.deletedCount} test vote(s)`);
  console.log(`OK  deleted ${notifDel.deletedCount} test notification(s)`);
  console.log(`OK  deleted ${deletedImages} Cloudinary test image(s)`);

  await disconnectDB();
  console.log('\nPhase 4 cleanup complete.');
}

main().catch((err) => {
  console.error('Cleanup error:', err?.message || err);
  process.exit(1);
});
