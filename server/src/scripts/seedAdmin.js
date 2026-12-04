import 'dotenv/config';
import { connectDB, disconnectDB } from '../config/db.js';
import { env } from '../config/env.js';
import { seedAdminUser } from '../services/seedService.js';

async function run() {
  try {
    if (!env.MONGODB_URI) {
      throw new Error('MONGODB_URI is required to run the admin seed script.');
    }

    await connectDB(env.MONGODB_URI);

    const result = await seedAdminUser({
      name: process.env.ADMIN_SEED_NAME,
      email: process.env.ADMIN_SEED_EMAIL,
      password: process.env.ADMIN_SEED_PASSWORD,
    });

    if (result.status === 'already_exists') {
      console.log(`[seed:admin] Admin account already exists for ${result.user.email}`);
    } else {
      console.log(`[seed:admin] Admin account created for ${result.user.email}`);
    }
  } catch (error) {
    console.error(`[seed:admin] Failed: ${error.message}`);
    process.exitCode = 1;
  } finally {
    await disconnectDB();
  }
}

run();

