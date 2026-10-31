import type { PrismaClient } from '@prisma/client';
import { organizationData } from './organization-data';

export async function seedOrganization(prisma: PrismaClient) {
  await prisma.$transaction(async (transaction) => {
    for (const [siteOrder, siteData] of organizationData.entries()) {
      const site = await transaction.site.upsert({
        where: { name: siteData.name },
        create: { name: siteData.name, sortOrder: siteOrder },
        update: {},
      });
      for (const [buOrder, buData] of siteData.businessUnits.entries()) {
        const businessUnit = await transaction.businessUnit.upsert({
          where: { siteId_code: { siteId: site.id, code: buData.code } },
          create: {
            siteId: site.id,
            code: buData.code,
            name: buData.name,
            sortOrder: buOrder,
          },
          update: {},
        });
        for (const [departmentOrder, name] of buData.departments.entries()) {
          const department = await transaction.department.upsert({
            where: {
              businessUnitId_name: { businessUnitId: businessUnit.id, name },
            },
            create: {
              businessUnitId: businessUnit.id,
              name,
              sortOrder: departmentOrder,
            },
            update: {},
          });
          if (department.sortOrder !== departmentOrder)
            await transaction.department.update({
              where: { id: department.id },
              data: { sortOrder: departmentOrder },
            });
        }
      }
    }
  });
}
