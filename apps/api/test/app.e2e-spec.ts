import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/common/prisma/prisma.service';

describe('HRMS API Phase 1 (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/v1/health returns ok', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);
    expect(res.body.status).toBe('ok');
  });

  it('blocks unauthenticated access to /api/v1/branches', async () => {
    await request(app.getHttpServer()).get('/api/v1/branches').expect(401);
  });

  it('logs in seeded admin, enforces mustChangePassword if active, and allows /api/v1/auth/me', async () => {
    const admin = await prisma.user.findUnique({ where: { email: 'admin@admin.com' } });
    if (!admin) return; // Skip if DB wasn't seeded in test env

    if (admin.mustChangePassword) {
      const loginRes = await request(app.getHttpServer())
        .post('/api/v1/auth/login')
        .send({ email: 'admin@admin.com', password: 'admin@1234' })
        .expect(200);

      expect(loginRes.body.user.mustChangePassword).toBe(true);

      // Should block /branches until password is changed
      await request(app.getHttpServer())
        .get('/api/v1/branches')
        .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
        .expect(403);

      // /auth/me should still be accessible
      await request(app.getHttpServer())
        .get('/api/v1/auth/me')
        .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
        .expect(200);
    }
  });
});
