import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';

export interface AuditEntryInput {
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId: string;
  branchId?: string | null;
  beforeJson?: unknown;
  afterJson?: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  async log(entry: AuditEntryInput): Promise<void> {
    await this.prisma.auditLog.create({
      data: {
        actorUserId: entry.actorUserId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        branchId: entry.branchId ?? null,
        beforeJson: entry.beforeJson !== undefined ? (entry.beforeJson as Prisma.InputJsonValue) : undefined,
        afterJson: entry.afterJson !== undefined ? (entry.afterJson as Prisma.InputJsonValue) : undefined,
        ipAddress: entry.ipAddress ?? null,
        userAgent: entry.userAgent ?? null,
      },
    });
  }
}
