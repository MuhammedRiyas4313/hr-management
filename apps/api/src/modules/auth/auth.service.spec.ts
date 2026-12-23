import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as argon2 from 'argon2';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  const mockPrisma: any = {
    user: { findUnique: jest.fn(), update: jest.fn() },
    refreshToken: { create: jest.fn(), findUnique: jest.fn(), update: jest.fn(), updateMany: jest.fn() },
  };
  const mockJwt = { signAsync: jest.fn().mockResolvedValue('access.jwt.token') } as unknown as JwtService;
  const mockConfig = {
    get: jest.fn().mockReturnValue('7d'),
    getOrThrow: jest.fn().mockReturnValue('secret'),
  } as unknown as ConfigService;
  const mockAudit = { log: jest.fn().mockResolvedValue(undefined) } as any;

  let service: AuthService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new AuthService(mockPrisma, mockJwt, mockConfig, mockAudit);
  });

  it('rejects invalid password on login', async () => {
    const hash = await argon2.hash('correct-pass', { type: argon2.argon2id });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      email: 'admin@admin.com',
      passwordHash: hash,
      isActive: true,
    });

    await expect(service.login({ email: 'admin@admin.com', password: 'wrong-pass' })).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('revokes all tokens when a revoked refresh token is reused', async () => {
    mockPrisma.refreshToken.findUnique.mockResolvedValue({
      id: 'rt1',
      userId: 'u1',
      revokedAt: new Date(),
      expiresAt: new Date(Date.now() + 10000),
    });

    await expect(service.refresh('reused-token')).rejects.toThrow(UnauthorizedException);
    expect(mockPrisma.refreshToken.updateMany).toHaveBeenCalledWith({
      where: { userId: 'u1', revokedAt: null },
      data: { revokedAt: expect.any(Date) },
    });
  });

  it('rejects changePassword if new password equals current password', async () => {
    const hash = await argon2.hash('admin@1234', { type: argon2.argon2id });
    mockPrisma.user.findUnique.mockResolvedValue({
      id: 'u1',
      passwordHash: hash,
    });

    await expect(
      service.changePassword('u1', { currentPassword: 'admin@1234', newPassword: 'admin@1234' }),
    ).rejects.toThrow(BadRequestException);
  });
});
