import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../common/prisma/prisma.service';

@Injectable()
export class EmployeeCodeService {
  constructor(private readonly prisma: PrismaService) {}

  async generateNextCode(tx: Prisma.TransactionClient, targetYear?: number): Promise<string> {
    const year = targetYear ?? new Date().getFullYear();
    const record = await tx.employeeCodeSequence.upsert({
      where: { year },
      update: { lastSeq: { increment: 1 } },
      create: { year, lastSeq: 1 },
    });
    return `EMP-${year}-${String(record.lastSeq).padStart(4, '0')}`;
  }

  async previewNextCode(targetYear?: number): Promise<string> {
    const year = targetYear ?? new Date().getFullYear();
    const record = await this.prisma.employeeCodeSequence.findUnique({ where: { year } });
    const nextSeq = (record?.lastSeq ?? 0) + 1;
    return `EMP-${year}-${String(nextSeq).padStart(4, '0')}`;
  }
}
