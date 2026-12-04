import 'dotenv/config';
import { User } from '../models/User.js';
import { Complaint } from '../models/Complaint.js';
import { Vote } from '../models/Vote.js';
import { AdminNotification } from '../models/AdminNotification.js';
import { connectDB, disconnectDB } from '../config/db.js';

await connectDB(process.env.MONGODB_URI);
const users = await User.find({ email: /@civix\.test$/ }).select('_id');
const userIds = users.map((u) => u._id);
const complaints = await Complaint.find({ reporter: { $in: userIds } }).select('_id');
const complaintIds = complaints.map((c) => c._id);
const votes = await Vote.countDocuments({ $or: [{ user: { $in: userIds } }, { complaint: { $in: complaintIds } }] });
const notifs = await AdminNotification.countDocuments({ complaint: { $in: complaintIds } });
console.log(`test_users=${users.length} test_complaints=${complaints.length} test_votes=${votes} test_notifications=${notifs}`);
await disconnectDB();
