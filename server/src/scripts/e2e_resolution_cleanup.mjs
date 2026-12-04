// Phase 5 E2E cleanup — deletes ONLY dedicated test records created by
// e2e_resolution.mjs (all @civix.test accounts whose email starts with
// "e2e-res-" and their complaints, votes, notifications, resolution
// verifications, and Cloudinary images). Never touches unrelated records.
import 'dotenv/config';
import mongoose from 'mongoose';
import { User } from '../models/User.js';
import { Complaint } from '../models/Complaint.js';
import { Vote } from '../models/Vote.js';
import { AdminNotification } from '../models/AdminNotification.js';
import { ResolutionVerification } from '../models/ResolutionVerification.js';
import { connectDB, disconnectDB } from '../config/db.js';
import { deleteImage } from '../services/cloudinaryService.js';

async function main() {
  await connectDB(process.env.MONGODB_URI);

  const testUsers = await User.find({ email: /^e2e-res-.*@civix\.test$/ }).select('_id');
  const userIds = testUsers.map((u) => u._id);

  const testComplaints = await Complaint.find({ reporter: { $in: userIds } });
  const complaintIds = testComplaints.map((c) => c._id);
  const imageIds = testComplaints.flatMap((c) => {
    const ids = (c.images || []).map((i) => i.publicId);
    const ev = (c.currentResolutionReport?.evidenceImages || []).map((i) => i.publicId);
    return ids.concat(ev);
  });

  const voteDel = await Vote.deleteMany({ $or: [{ user: { $in: userIds } }, { complaint: { $in: complaintIds } }] });
  const notifDel = await AdminNotification.deleteMany({ complaint: { $in: complaintIds } });
  const resDel = await ResolutionVerification.deleteMany({ $or: [{ user: { $in: userIds } }, { complaint: { $in: complaintIds } }] });

  const complaintDel = await Complaint.deleteMany({ _id: { $in: complaintIds } });
  const userDel = await User.deleteMany({ _id: { $in: userIds } });

  let deletedImages = 0;
  for (const pid of new Set(imageIds)) {
    try {
      await deleteImage(pid);
      deletedImages += 1;
    } catch { /* already gone */ }
  }

  console.log(`OK  deleted ${userDel.deletedCount} test citizen(s)`);
  console.log(`OK  deleted ${complaintDel.deletedCount} test complaint(s)`);
  console.log(`OK  deleted ${voteDel.deletedCount} test vote(s)`);
  console.log(`OK  deleted ${notifDel.deletedCount} test notification(s)`);
  console.log(`OK  deleted ${resDel.deletedCount} resolution verification record(s)`);
  console.log(`OK  deleted ${deletedImages} Cloudinary test image(s)`);

  await disconnectDB();
  console.log('\nPhase 5 cleanup complete.');
}

main().catch((err) => {
  console.error('Cleanup error:', err?.message || err);
  process.exit(1);
});
