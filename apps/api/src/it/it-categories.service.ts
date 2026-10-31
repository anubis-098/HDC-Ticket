import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { uuidPattern } from '../public-tickets/ticket-input';
import { admin, input, type Actor } from './it-accounts.service';

@Injectable()
export class ItCategoriesService {
  constructor(private readonly db: PrismaService) {}

  list(user: Actor) {
    if (user.role !== 'MANAGER') admin(user);
    return this.db.category.findMany({
      select: {
        id: true,
        key: true,
        name: true,
        parentId: true,
        isActive: true,
        sortOrder: true,
        approvalPolicy: true,
        approvalMethod: true,
        approvalInstructions: true,
        approverId: true,
        _count: { select: { tickets: true } },
      },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
    });
  }

  private name(value: unknown) {
    if (typeof value !== 'string' || !value.trim() || value.trim().length > 100)
      throw new BadRequestException('ชื่อหัวข้อต้องมี 1–100 ตัวอักษร');
    return value.trim();
  }

  private async approval(body: Record<string, unknown>) {
    const result: { approvalPolicy?: string; approvalMethod?: string; approvalInstructions?: string; approverId?: string | null } = {};
    if (body.approverId !== undefined) {
      if (body.approverId !== null && (typeof body.approverId !== 'string' || !uuidPattern.test(body.approverId) || !(await this.db.itUser.findFirst({ where: { id: body.approverId, role: 'MANAGER', isActive: true, email: { not: null } } })))) throw new BadRequestException('ผู้อนุมัติไม่พร้อมใช้งาน');
      result.approverId = body.approverId as string | null;
    }
    if (body.approvalPolicy !== undefined) {
      if (typeof body.approvalPolicy !== 'string' || !['INHERIT', 'REQUIRED', 'NONE'].includes(body.approvalPolicy))
        throw new BadRequestException('เงื่อนไขการอนุมัติไม่ถูกต้อง');
      result.approvalPolicy = body.approvalPolicy;
    }
    if (body.approvalMethod !== undefined) {
      if (typeof body.approvalMethod !== 'string' || !['SYSTEM', 'EVIDENCE', 'EITHER'].includes(body.approvalMethod))
        throw new BadRequestException('วิธีอนุมัติไม่ถูกต้อง');
      result.approvalMethod = body.approvalMethod;
    }
    if (body.approvalInstructions !== undefined) {
      if (typeof body.approvalInstructions !== 'string' || body.approvalInstructions.trim().length > 1000)
        throw new BadRequestException('คำแนะนำต้องไม่เกิน 1,000 ตัวอักษร');
      result.approvalInstructions = body.approvalInstructions.trim();
    }
    return result;
  }

  private order(value: unknown) {
    if (!Number.isInteger(value) || Number(value) < 0 || Number(value) > 10000)
      throw new BadRequestException('ลำดับแสดงผลต้องเป็นจำนวนเต็ม 0–10000');
    return Number(value);
  }

  private async parent(id: unknown, selfId?: string) {
    if (id === null) return null;
    if (typeof id !== 'string' || !uuidPattern.test(id))
      throw new BadRequestException('หัวข้อหลักไม่ถูกต้อง');
    const parent = await this.db.category.findUnique({ where: { id } });
    if (!parent || !parent.isActive)
      throw new BadRequestException('หัวข้อหลักไม่พร้อมใช้งาน');
    const visited = new Set<string>();
    let current = parent;
    while (current) {
      if (current.id === selfId || visited.has(current.id))
        throw new BadRequestException(
          'ไม่สามารถย้ายหัวข้อไปอยู่ใต้หัวข้อของตัวเอง',
        );
      visited.add(current.id);
      if (!current.parentId) break;
      const next = await this.db.category.findUnique({
        where: { id: current.parentId },
      });
      if (!next || !next.isActive)
        throw new BadRequestException('หัวข้อหลักไม่พร้อมใช้งาน');
      current = next;
    }
    return id;
  }

  private async duplicate(
    name: string,
    parentId: string | null,
    excludeId?: string,
  ) {
    const sibling = await this.db.category.findFirst({
      where: {
        name,
        parentId,
        isActive: true,
        ...(excludeId ? { id: { not: excludeId } } : {}),
      },
    });
    if (sibling) throw new ConflictException('มีหัวข้อนี้ในระดับเดียวกันแล้ว');
  }

  async create(user: Actor, body: unknown) {
    admin(user);
    const b = input(body);
    if (
      Object.keys(b).some(
        (key) => !['name', 'parentId', 'sortOrder', 'approvalPolicy', 'approvalMethod', 'approvalInstructions', 'approverId'].includes(key),
      )
    )
      throw new BadRequestException('ข้อมูลหัวข้อไม่ถูกต้อง');
    const name = this.name(b.name);
    const parentId = await this.parent(b.parentId ?? null);
    const sortOrder = b.sortOrder === undefined ? 0 : this.order(b.sortOrder);
    await this.duplicate(name, parentId);
    return this.db.category.create({
      data: {
        key: `custom_${randomUUID().replaceAll('-', '')}`,
        name,
        parentId,
        sortOrder,
        ...await this.approval(b),
      },
    });
  }

  async update(user: Actor, id: string, body: unknown) {
    admin(user);
    const b = input(body);
    if (
      !Object.keys(b).length ||
      Object.keys(b).some(
        (key) => !['name', 'parentId', 'sortOrder', 'approvalPolicy', 'approvalMethod', 'approvalInstructions', 'approverId'].includes(key),
      )
    )
      throw new BadRequestException('ข้อมูลหัวข้อไม่ถูกต้อง');
    const current = await this.db.category.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('ไม่พบหัวข้อ');
    const name = b.name === undefined ? current.name : this.name(b.name);
    const parentId =
      b.parentId === undefined
        ? current.parentId
        : await this.parent(b.parentId, id);
    const sortOrder =
      b.sortOrder === undefined ? current.sortOrder : this.order(b.sortOrder);
    await this.duplicate(name, parentId, id);
    return this.db.category.update({
      where: { id },
      data: { name, parentId, sortOrder, ...await this.approval(b) },
    });
  }

  async archive(user: Actor, id: string) {
    admin(user);
    const categories = await this.db.category.findMany({
      select: { id: true, parentId: true },
    });
    if (!categories.some((category) => category.id === id))
      throw new NotFoundException('ไม่พบหัวข้อ');
    const ids = new Set([id]);
    let size = -1;
    while (size !== ids.size) {
      size = ids.size;
      for (const category of categories)
        if (category.parentId && ids.has(category.parentId))
          ids.add(category.id);
    }
    await this.db.category.updateMany({
      where: { id: { in: [...ids] } },
      data: { isActive: false },
    });
    return { archived: ids.size };
  }

  async restore(user: Actor, id: string) {
    admin(user);
    const category = await this.db.category.findUnique({ where: { id } });
    if (!category) throw new NotFoundException('ไม่พบหัวข้อ');
    if (category.parentId) await this.parent(category.parentId);
    await this.duplicate(category.name, category.parentId, id);
    return this.db.category.update({ where: { id }, data: { isActive: true } });
  }
}
