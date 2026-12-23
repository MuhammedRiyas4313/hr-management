import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AccessScope, AuthUserDto } from '@hrms/shared';
import * as argon2 from 'argon2';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { CreateUserDto, UpdateUserAccessDto } from './dto/user.dto';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditService: AuditService,
  ) {}

  async listRoles() {
    return this.prisma.role.findMany({
      orderBy: { code: 'asc' },
      include: {
        rolePermissions: {
          include: { permission: { select: { code: true, module: true } } },
        },
      },
    });
  }

  async listUsers(actor: AuthUserDto, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const where =
      actor.effectiveScope === AccessScope.ORGANIZATION
        ? {}
        : {
            OR: [
              { primaryBranchId: { in: actor.permittedBranchIds } },
              { branchScopes: { some: { branchId: { in: actor.permittedBranchIds } } } },
            ],
          };

    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          email: true,
          fullName: true,
          isActive: true,
          mustChangePassword: true,
          primaryBranchId: true,
          lastLoginAt: true,
          createdAt: true,
          userRoles: { include: { role: { select: { code: true, name: true, scope: true } } } },
          branchScopes: { select: { branchId: true } },
          departmentScopes: { select: { departmentId: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    };
  }

  async createUser(actor: AuthUserDto, dto: CreateUserDto) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) {
      throw new ConflictException(`User with email ${email} already exists`);
    }

    const roles = await this.prisma.role.findMany({ where: { code: { in: dto.roleCodes } } });
    if (roles.length !== dto.roleCodes.length) {
      throw new BadRequestException('One or more roleCodes are invalid');
    }

    const passwordHash = await argon2.hash(dto.password, { type: argon2.argon2id });

    const created = await this.prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          fullName: dto.fullName.trim(),
          passwordHash,
          primaryBranchId: dto.primaryBranchId ?? null,
          mustChangePassword: dto.mustChangePassword ?? true,
          userRoles: {
            create: roles.map((r) => ({ roleId: r.id })),
          },
          branchScopes: dto.branchScopeIds?.length
            ? { create: dto.branchScopeIds.map((branchId) => ({ branchId })) }
            : undefined,
          departmentScopes: dto.departmentScopeIds?.length
            ? { create: dto.departmentScopeIds.map((departmentId) => ({ departmentId })) }
            : undefined,
        },
        select: {
          id: true,
          email: true,
          fullName: true,
          isActive: true,
          mustChangePassword: true,
          primaryBranchId: true,
          createdAt: true,
        },
      });

      return user;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'USER_CREATED',
      entityType: 'User',
      entityId: created.id,
      branchId: created.primaryBranchId,
      afterJson: { email: created.email, roleCodes: dto.roleCodes },
    });

    return created;
  }

  async updateUserAccess(actor: AuthUserDto, userId: string, dto: UpdateUserAccessDto) {
    const existing = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!existing) {
      throw new NotFoundException('User not found');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: {
          isActive: dto.isActive ?? existing.isActive,
          primaryBranchId: dto.primaryBranchId !== undefined ? dto.primaryBranchId : existing.primaryBranchId,
        },
      });

      if (dto.roleCodes) {
        const roles = await tx.role.findMany({ where: { code: { in: dto.roleCodes } } });
        if (roles.length !== dto.roleCodes.length) {
          throw new BadRequestException('One or more roleCodes are invalid');
        }
        await tx.userRole.deleteMany({ where: { userId } });
        await tx.userRole.createMany({
          data: roles.map((r) => ({ userId, roleId: r.id })),
        });
      }

      if (dto.branchScopeIds) {
        await tx.userBranchScope.deleteMany({ where: { userId } });
        if (dto.branchScopeIds.length > 0) {
          await tx.userBranchScope.createMany({
            data: dto.branchScopeIds.map((branchId) => ({ userId, branchId })),
          });
        }
      }

      if (dto.departmentScopeIds) {
        await tx.userDepartmentScope.deleteMany({ where: { userId } });
        if (dto.departmentScopeIds.length > 0) {
          await tx.userDepartmentScope.createMany({
            data: dto.departmentScopeIds.map((departmentId) => ({ userId, departmentId })),
          });
        }
      }
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'USER_ACCESS_UPDATED',
      entityType: 'User',
      entityId: userId,
      afterJson: dto,
    });

    return this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        fullName: true,
        isActive: true,
        primaryBranchId: true,
        userRoles: { include: { role: { select: { code: true, name: true, scope: true } } } },
        branchScopes: { select: { branchId: true } },
        departmentScopes: { select: { departmentId: true } },
      },
    });
  }
}
