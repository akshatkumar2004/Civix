import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { User } from '../models/User.js';

const SALT_ROUNDS = 10;

const adminSeedSchema = z.object({
  name: z.string().trim().min(2, 'ADMIN_SEED_NAME must be at least 2 characters').max(80),
  email: z.string().trim().toLowerCase().email('ADMIN_SEED_EMAIL must be a valid email'),
  password: z
    .string()
    .min(12, 'ADMIN_SEED_PASSWORD must be at least 12 characters')
    .max(128),
});

export async function seedAdminUser(input) {
  const parsed = adminSeedSchema.safeParse(input);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Invalid admin seed configuration: ${details}`);
  }

  const { name, email, password } = parsed.data;
  const existing = await User.findOne({ email });

  if (existing) {
    if (existing.role === 'admin') {
      return {
        status: 'already_exists',
        user: existing.toPublicJSON(),
      };
    }

    throw new Error(
      `Cannot seed admin: a non-admin account already exists for ${email}`
    );
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
  const admin = await User.create({
    name,
    email,
    passwordHash,
    role: 'admin',
  });

  return {
    status: 'created',
    user: admin.toPublicJSON(),
  };
}

