import 'reflect-metadata';
import { ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { HealthService } from '../src/health/health.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { organizationData } from '../prisma/organization-data';

describe('database readiness', () => {
  it('reports connected only after a successful database query', async () => {
    const query = vi.fn().mockResolvedValue([{ result: 1 }]);
    const service = new HealthService({
      $queryRaw: query,
    } as unknown as PrismaService);
    await expect(service.check()).resolves.toEqual({
      status: 'ok',
      database: 'connected',
    });
    expect(query).toHaveBeenCalledOnce();
  });
  it('returns 503 without leaking database errors', async () => {
    const service = new HealthService({
      $queryRaw: vi
        .fn()
        .mockRejectedValue(new Error('private connection details')),
    } as unknown as PrismaService);
    await expect(service.check()).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    await expect(service.check()).rejects.toMatchObject({
      response: { status: 'unavailable', database: 'unavailable' },
    });
  });
});

describe('authoritative organization seed', () => {
  it('contains the exact site and BU ordering and all 35 active departments', () => {
    expect(organizationData.map((site) => site.name)).toEqual(['CDC', 'HDC']);
    const units = organizationData.flatMap((site) => [...site.businessUnits]);
    expect(units.map((unit) => unit.name)).toEqual([
      'Fresh Food',
      'Dry Food',
      'Support',
      'Operation',
      'Support',
    ]);
    expect(units.map((unit) => unit.departments.length)).toEqual([11, 6, 8, 6, 4]);
    expect(units.flatMap((unit) => [...unit.departments])).toHaveLength(35);
    expect(units[0].departments).toContain('Data Entry FD-FT');
    expect(units[0].departments).toContain('Operation FV');
    expect(units[3].departments).toContain('KPI Reporter');
    expect(units[4].departments).toContain('IT Support');
  });
});
