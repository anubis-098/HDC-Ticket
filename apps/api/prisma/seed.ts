import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { seedOrganization } from './seed-organization';
import { seedCategories } from './seed-categories';

const prisma = new PrismaClient();
seedOrganization(prisma)
  .then(() => seedCategories(prisma))
  .then(() => console.info('Organization seed completed: CDC and HDC.'))
  .catch(() => {
    console.error('Organization seed failed. Check database configuration.');
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
