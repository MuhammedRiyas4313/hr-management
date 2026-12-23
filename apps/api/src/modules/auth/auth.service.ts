import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AccessScope, AuthTokenResponse, AuthUserDto } from '@hrms/shared';
import * as argon2 from 'argon2';
import { createHash, randomBytes } from 'crypto';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ChangePasswordDto } from './dto/change-password.dto';
import { LoginDto } from './dto/login.dto';

const SCOPE_RANK: Record<AccessScope, number> = {
  [AccessScope.ORGANIZATION]: 5,
  [AccessScope.BRANCH]: 4,
  [AccessScope.DEPARTMENT]: 3,
  [AccessScope.REPORTING_TREE]: 2,
  [AccessScope.SELF]: 1,
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly auditService: AuditService,
  ) {}

  private hashToken(rawToken: string): string {
    return createHash('sha256').update(rawToken).digest('hex');
  }

  private parseRefreshDays(): number {
    const raw = this.configService.get<string>('JWT_REFRESH_EXPIRES_IN') ?? '7d';
    const match = /^(\d+)d$/.exec(raw);
    return match ? Number(match[1]) : 7;
  }

  async getAuthUserById(userId: string): Promise<AuthUserDto> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        userRoles: {
          include: {
            role: {
              include: {
                rolePermissions: { include: { permission: true } },
              },
            },
          },
        },
        branchScopes: { select: { branchId: true } },
        departmentScopes: { select: { departmentId: true } },
      },
    });

    if (!user || !user.isActive) {
      throw new UnauthorizedException('User account is inactive or not found');
    }

    const roles = user.userRoles.map((ur) => ({
      code: ur.role.code,
      name: ur.role.name,
      scope: ur.role.scope as AccessScope,
    }));

    const permissionsSet = new Set<string>();
    let effectiveScope: AccessScope = AccessScope.SELF;

    for (const ur of user.userRoles) {
      const scope = ur.role.scope as AccessScope;
      if (SCOPE_RANK[scope] > SCOPE_RANK[effectiveScope]) {
        effectiveScope = scope;
      }
      for (const rp of ur.role.rolePermissions) {
        permissionsSet.add(rp.permission.code);
      }
    }

    const permittedBranchIds = new Set<string>(user.branchScopes.map((b) => b.branchId));
    if (user.primaryBranchId) {
      permittedBranchIds.add(user.primaryBranchId);
    }

    return {
      id: user.id,
      email: user.email,
      fullName: user.fullName,
      isActive: user.isActive,
      mustChangePassword: user.mustChangePassword,
      primaryBranchId: user.primaryBranchId,
      permittedBranchIds: Array.from(permittedBranchIds),
      permittedDepartmentIds: user.departmentScopes.map((d) => d.departmentId),
      roles,
      permissions: Array.from(permissionsSet),
      effectiveScope,
    };
  }

  private async issueTokens(
    user: AuthUserDto,
    meta?: { ipAddress?: string; userAgent?: string },
  ): Promise<AuthTokenResponse> {
    const accessToken = await this.jwtService.signAsync(
      { sub: user.id, email: user.email, type: 'access' },
      {
        secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: (this.configService.get<string>('JWT_ACCESS_EXPIRES_IN') ?? '15m') as any,
      },
    );

    const rawRefreshToken = randomBytes(48).toString('hex');
    const tokenHash = this.hashToken(rawRefreshToken);
    const expiresAt = new Date(Date.now() + this.parseRefreshDays() * 24 * 60 * 60 * 1000);

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
        ipAddress: meta?.ipAddress ?? null,
        userAgent: meta?.userAgent ?? null,
      },
    });

    return { accessToken, refreshToken: rawRefreshToken, user };
  }

  async login(
    dto: LoginDto,
    meta?: { ipAddress?: string; userAgent?: string },
  ): Promise<AuthTokenResponse> {
    const email = dto.email.trim().toLowerCase();
    const userRecord = await this.prisma.user.findUnique({ where: { email } });

    if (!userRecord || !userRecord.isActive) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const valid = await argon2.verify(userRecord.passwordHash, dto.password);
    if (!valid) {
      throw new UnauthorizedException('Invalid email or password');
    }

    await this.prisma.user.update({
      where: { id: userRecord.id },
      data: { lastLoginAt: new Date() },
    });

    const authUser = await this.getAuthUserById(userRecord.id);
    await this.auditService.log({
      actorUserId: authUser.id,
      action: 'AUTH_LOGIN',
      entityType: 'User',
      entityId: authUser.id,
      ipAddress: meta?.ipAddress,
      userAgent: meta?.userAgent,
    });

    return this.issueTokens(authUser, meta);
  }

  async refresh(
    rawRefreshToken: string,
    meta?: { ipAddress?: string; userAgent?: string },
  ): Promise<AuthTokenResponse> {
    const tokenHash = this.hashToken(rawRefreshToken);
    const existing = await this.prisma.refreshToken.findUnique({ where: { tokenHash } });

    if (!existing) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (existing.revokedAt) {
      // Reuse detection: revoke all active tokens for this user
      await this.prisma.refreshToken.updateMany({
        where: { userId: existing.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException('Refresh token reuse detected. Please log in again.');
    }

    if (existing.expiresAt <= new Date()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    await this.prisma.refreshToken.update({
      where: { id: existing.id },
      data: { revokedAt: new Date() },
    });

    const authUser = await this.getAuthUserById(existing.userId);
    return this.issueTokens(authUser, meta);
  }

  async logout(userId: string, rawRefreshToken?: string): Promise<void> {
    if (rawRefreshToken) {
      const tokenHash = this.hashToken(rawRefreshToken);
      await this.prisma.refreshToken.updateMany({
        where: { userId, tokenHash, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    } else {
      await this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }
  }

  async changePassword(userId: string, dto: ChangePasswordDto): Promise<AuthUserDto> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const matchesCurrent = await argon2.verify(user.passwordHash, dto.currentPassword);
    if (!matchesCurrent) {
      throw new BadRequestException('Current password is incorrect');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException('New password must differ from current password');
    }

    const newHash = await argon2.hash(dto.newPassword, { type: argon2.argon2id });

    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash: newHash,
        mustChangePassword: false,
        passwordChangedAt: new Date(),
      },
    });

    // Revoke existing refresh tokens on password change
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    await this.auditService.log({
      actorUserId: userId,
      action: 'AUTH_PASSWORD_CHANGED',
      entityType: 'User',
      entityId: userId,
    });

    return this.getAuthUserById(userId);
  }
}
