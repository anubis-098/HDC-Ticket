import type { PrismaClient } from '@prisma/client';

export async function seedCategories(prisma: PrismaClient) {
  const categories = [
    ['computer', 'คอมพิวเตอร์'],
    ['printer', 'เครื่องพิมพ์'],
    ['network', 'อินเทอร์เน็ต / เครือข่าย'],
    ['software', 'โปรแกรม / ระบบงาน'],
    ['email', 'อีเมล'],
    ['other', 'อื่น ๆ / ไม่แน่ใจ'],
  ];
  for (const [sortOrder, [key, name]] of categories.entries()) {
    await prisma.category.upsert({
      where: { key },
      create: { key, name, sortOrder },
      update: {},
    });
  }
}
