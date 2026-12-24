import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { AuthUserDto } from '@hrms/shared';
import { OnboardingStatus, OnboardingTaskStatus } from '@prisma/client';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { EmployeeScopeService } from '../employees/employee-scope.helper';
import {
  AssignOnboardingDto,
  CreateOnboardingTemplateDto,
  CreateTemplateTaskInput,
  UpdateOnboardingTaskDto,
} from './dto/onboarding.dto';

@Injectable()
export class EmployeeOnboardingService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scopeService: EmployeeScopeService,
    private readonly auditService: AuditService,
  ) {}

  private withProgress(onboarding: any) {
    if (!onboarding) return null;
    const tasks = onboarding.tasks ?? [];
    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(
      (t: any) =>
        t.status === OnboardingTaskStatus.COMPLETED || t.status === OnboardingTaskStatus.SKIPPED,
    ).length;
    const progressPercent = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    return {
      ...onboarding,
      totalTasks,
      completedTasks,
      progressPercent,
    };
  }

  async listTemplates() {
    return this.prisma.onboardingTemplate.findMany({
      orderBy: { code: 'asc' },
      include: { tasks: { orderBy: { sortOrder: 'asc' } } },
    });
  }

  async createTemplate(actor: AuthUserDto, dto: CreateOnboardingTemplateDto) {
    const code = dto.code.trim().toUpperCase();
    const existing = await this.prisma.onboardingTemplate.findUnique({ where: { code } });
    if (existing) throw new ConflictException(`Template code ${code} already exists`);

    const template = await this.prisma.onboardingTemplate.create({
      data: {
        code,
        name: dto.name.trim(),
        description: dto.description?.trim() || null,
        tasks: dto.tasks?.length
          ? {
              create: dto.tasks.map((t, idx) => ({
                title: t.title.trim(),
                description: t.description?.trim() || null,
                defaultOwnerRole: t.defaultOwnerRole || null,
                dueDaysFromStart: t.dueDaysFromStart ?? 7,
                sortOrder: t.sortOrder ?? idx + 1,
                isRequired: t.isRequired ?? true,
              })),
            }
          : undefined,
      },
      include: { tasks: { orderBy: { sortOrder: 'asc' } } },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'ONBOARDING_TEMPLATE_CREATED',
      entityType: 'OnboardingTemplate',
      entityId: template.id,
      afterJson: { code: template.code, name: template.name },
    });

    return template;
  }

  async addTemplateTask(actor: AuthUserDto, templateId: string, dto: CreateTemplateTaskInput) {
    const template = await this.prisma.onboardingTemplate.findUnique({ where: { id: templateId } });
    if (!template) throw new NotFoundException('Onboarding template not found');

    const task = await this.prisma.onboardingTemplateTask.create({
      data: {
        templateId,
        title: dto.title.trim(),
        description: dto.description?.trim() || null,
        defaultOwnerRole: dto.defaultOwnerRole || null,
        dueDaysFromStart: dto.dueDaysFromStart ?? 7,
        sortOrder: dto.sortOrder ?? 0,
        isRequired: dto.isRequired ?? true,
      },
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'ONBOARDING_TEMPLATE_TASK_ADDED',
      entityType: 'OnboardingTemplateTask',
      entityId: task.id,
      afterJson: task,
    });

    return task;
  }

  async assignOnboarding(actor: AuthUserDto, employeeId: string, dto: AssignOnboardingDto) {
    const emp = await this.prisma.employee.findUnique({ where: { id: employeeId } });
    if (!emp) throw new NotFoundException('Employee not found');
    await this.scopeService.assertCanAccessEmployee(actor, emp);

    const template = await this.prisma.onboardingTemplate.findUnique({
      where: { id: dto.templateId },
      include: { tasks: { orderBy: { sortOrder: 'asc' } } },
    });
    if (!template) throw new NotFoundException('Onboarding template not found');

    const startDate = dto.startDate ? new Date(dto.startDate) : emp.joiningDate;

    const created = await this.prisma.$transaction(async (tx) => {
      const onboarding = await tx.employeeOnboarding.create({
        data: {
          employeeId,
          templateId: template.id,
          status: OnboardingStatus.IN_PROGRESS,
          startDate,
          notes: dto.notes?.trim() || null,
          createdByUserId: actor.id,
          tasks: {
            create: template.tasks.map((t) => {
              const dueDate = new Date(startDate);
              dueDate.setUTCDate(dueDate.getUTCDate() + t.dueDaysFromStart);
              return {
                templateTaskId: t.id,
                title: t.title,
                description: t.description,
                dueDate,
                sortOrder: t.sortOrder,
                status: OnboardingTaskStatus.PENDING,
              };
            }),
          },
        },
        include: { tasks: { orderBy: { sortOrder: 'asc' } } },
      });

      await tx.employeeLifecycleEvent.create({
        data: {
          employeeId,
          eventType: 'ONBOARDING_STARTED',
          title: `Onboarding Assigned: ${template.name}`,
          description: `${template.tasks.length} onboarding tasks assigned.`,
          effectiveDate: startDate,
          metadata: { templateId: template.id, onboardingId: onboarding.id },
          performedByUserId: actor.id,
        },
      });

      return onboarding;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_ONBOARDING_ASSIGNED',
      entityType: 'EmployeeOnboarding',
      entityId: created.id,
      branchId: emp.branchId,
      afterJson: { employeeId, templateId: template.id },
    });

    return this.withProgress(created);
  }

  async getEmployeeOnboarding(actor: AuthUserDto, employeeId: string) {
    const emp = await this.prisma.employee.findUnique({ where: { id: employeeId } });
    if (!emp) throw new NotFoundException('Employee not found');
    await this.scopeService.assertCanAccessEmployee(actor, emp);

    const onboarding = await this.prisma.employeeOnboarding.findFirst({
      where: { employeeId },
      orderBy: { createdAt: 'desc' },
      include: { tasks: { orderBy: { sortOrder: 'asc' } } },
    });

    return this.withProgress(onboarding);
  }

  async updateOnboardingTask(
    actor: AuthUserDto,
    employeeId: string,
    taskId: string,
    dto: UpdateOnboardingTaskDto,
  ) {
    const emp = await this.prisma.employee.findUnique({ where: { id: employeeId } });
    if (!emp) throw new NotFoundException('Employee not found');
    await this.scopeService.assertCanAccessEmployee(actor, emp);

    const task = await this.prisma.employeeOnboardingTask.findFirst({
      where: { id: taskId, onboarding: { employeeId } },
      include: { onboarding: true },
    });
    if (!task) throw new NotFoundException('Onboarding task not found');

    const isDone =
      dto.status === OnboardingTaskStatus.COMPLETED || dto.status === OnboardingTaskStatus.SKIPPED;

    const updated = await this.prisma.$transaction(async (tx) => {
      await tx.employeeOnboardingTask.update({
        where: { id: taskId },
        data: {
          status: dto.status ?? task.status,
          assignedToUserId:
            dto.assignedToUserId !== undefined ? dto.assignedToUserId : task.assignedToUserId,
          dueDate:
            dto.dueDate !== undefined ? (dto.dueDate ? new Date(dto.dueDate) : null) : task.dueDate,
          notes: dto.notes !== undefined ? dto.notes : task.notes,
          completedAt: dto.status ? (isDone ? new Date() : null) : task.completedAt,
          completedByUserId: dto.status ? (isDone ? actor.id : null) : task.completedByUserId,
        },
      });

      const allTasks = await tx.employeeOnboardingTask.findMany({
        where: { onboardingId: task.onboardingId },
        orderBy: { sortOrder: 'asc' },
      });

      const allFinished =
        allTasks.length > 0 &&
        allTasks.every(
          (t) =>
            t.status === OnboardingTaskStatus.COMPLETED ||
            t.status === OnboardingTaskStatus.SKIPPED,
        );

      const onboarding = await tx.employeeOnboarding.update({
        where: { id: task.onboardingId },
        data: {
          status: allFinished ? OnboardingStatus.COMPLETED : OnboardingStatus.IN_PROGRESS,
          completedAt: allFinished ? new Date() : null,
        },
        include: { tasks: { orderBy: { sortOrder: 'asc' } } },
      });

      if (allFinished && task.onboarding.status !== OnboardingStatus.COMPLETED) {
        await tx.employeeLifecycleEvent.create({
          data: {
            employeeId,
            eventType: 'ONBOARDING_COMPLETED',
            title: 'Onboarding Checklist Completed',
            description: 'All onboarding tasks have been completed.',
            effectiveDate: new Date(),
            performedByUserId: actor.id,
          },
        });
      }

      return onboarding;
    });

    await this.auditService.log({
      actorUserId: actor.id,
      action: 'EMPLOYEE_ONBOARDING_TASK_UPDATED',
      entityType: 'EmployeeOnboardingTask',
      entityId: taskId,
      branchId: emp.branchId,
      afterJson: dto,
    });

    return this.withProgress(updated);
  }
}
