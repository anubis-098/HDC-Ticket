import { PrismaClient } from '@prisma/client';
import 'dotenv/config';

const prisma = new PrismaClient();
async function main() {
  const accounts = await prisma.itUser.findMany({
    select: {
      id: true, username: true, fullName: true, email: true, employeeId: true,
      role: true, isActive: true, departmentId: true, passwordHash: true,
    },
    orderBy: { id: 'asc' },
  });
  process.stdout.write(JSON.stringify(accounts) + '\n');
}
main().catch(() => {
  console.error('Unable to export Ticket accounts from PostgreSQL.');
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
