/**
 * Prints a one-hour password reset link for a locked-out user. For when
 * outgoing email is not configured: npm run user:reset-link -- name@example.com
 */
import { PrismaClient } from '@prisma/client';
import { createRandomToken, hashSecret } from '../lib/security/tokens';

async function main() {
  const email = process.argv[2]?.toLowerCase().trim();
  if (!email) throw new Error('Usage: npm run user:reset-link -- name@example.com');
  const db = new PrismaClient();
  const user = await db.user.findUnique({ where: { email } });
  if (!user) throw new Error(`No user with the email ${email}`);
  const token = createRandomToken();
  await db.passwordResetToken.create({ data: { userId: user.id, tokenHash: await hashSecret(token), expiresAt: new Date(Date.now() + 60 * 60 * 1000) } });
  console.log(`${process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'}/reset-password?token=${token}`);
  await db.$disconnect();
}

main().catch((error) => { console.error(error.message); process.exit(1); });
