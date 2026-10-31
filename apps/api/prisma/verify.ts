import 'dotenv/config';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { seedOrganization } from './seed-organization';
import { organizationData } from './organization-data';

async function verify() {
  if (process.env.NODE_ENV === 'production')
    throw new Error('Verification requires a dedicated development database.');
  const prisma = new PrismaClient();
  try {
    await seedOrganization(prisma);
    const before = await prisma.department.findMany({ where: { isActive: true }, orderBy: { id: 'asc' } });
    await seedOrganization(prisma);
    const after = await prisma.department.findMany({ where: { isActive: true }, orderBy: { id: 'asc' } });
    assert.deepEqual(after, before);
    const sites = await prisma.site.findMany({
      orderBy: { sortOrder: 'asc' },
      include: {
        businessUnits: {
          where: { isActive: true },
          orderBy: { sortOrder: 'asc' },
          include: { departments: { where: { isActive: true }, orderBy: { sortOrder: 'asc' } } },
        },
      },
    });
    assert.deepEqual(
      sites.map((site) => ({
        name: site.name,
        businessUnits: site.businessUnits.map((bu) => ({
          code: bu.code,
          name: bu.name,
          departments: bu.departments.map((department) => department.name),
        })),
      })),
      organizationData,
    );
    const departmentCount = organizationData.reduce(
      (total, site) =>
        total + site.businessUnits.reduce((count, bu) => count + bu.departments.length, 0),
      0,
    );
    assert.equal(after.length, departmentCount);
    console.info(
      `Database verified: 2 sites, 4 BUs, ${departmentCount} exact departments; seed is idempotent.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

verify().catch(() => {
  console.error(
    'Database verification failed. Use a dedicated migrated development database.',
  );
  process.exitCode = 1;
});
