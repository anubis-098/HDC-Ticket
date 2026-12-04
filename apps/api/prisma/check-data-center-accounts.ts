import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { centralAccounts, centrallyManaged, type CentralAccount } from '../src/it/data-center-accounts';

const db = new PrismaClient();

async function main() {
  if (!centrallyManaged()) throw new Error('Data Center account configuration is missing.');
  const [central, local] = await Promise.all([
    centralAccounts<CentralAccount[]>(),
    db.itUser.findMany({ select: { id: true } }),
  ]);
  const ids = new Set(central.map(({ id }) => id));
  const missing = local.filter(({ id }) => !ids.has(id)).length;
  const admins = central.filter(({ role, isActive }) => role === 'ADMIN' && isActive).length;
  console.log(JSON.stringify({ centralAccounts: central.length, localAccounts: local.length, missing, activeAdministrators: admins }));
  if (missing || !admins) throw new Error('Complete the account migration before switching Ticket to Data Center.');
}

main()
  .catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : 'Data Center account preflight failed.');
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
