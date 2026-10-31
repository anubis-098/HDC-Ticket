import 'dotenv/config';
import { randomBytes } from 'node:crypto';
import argon2 from 'argon2';
import { PrismaClient } from '@prisma/client';

async function main() {
  const username = process.argv[2]?.trim().toLowerCase() ?? 'itadmin';
  const fullName = process.argv[3]?.trim() ?? 'IT Administrator';
  if (!/^[a-z0-9._-]{3,50}$/.test(username) || !fullName || fullName.length > 120)
    throw new Error('Provide a valid username and full name.');
  const prisma = new PrismaClient();
  try {
    if (await prisma.itUser.findUnique({ where: { username } })) {
      console.info(`IT account ${username} already exists. No password changed.`);
      return;
    }
    const password = randomBytes(24).toString('base64url');
    const passwordHash = await argon2.hash(password, { type: argon2.argon2id, memoryCost: 19456, timeCost: 3, parallelism: 1 });
    await prisma.itUser.create({ data: { username, fullName, passwordHash, role: 'ADMIN' } });
    console.info(`Username: ${username}`);
    console.info(`One-time password: ${password}`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch(() => { console.error('Could not create the IT account.'); process.exitCode = 1; });
