import type { CompanyRole, Prisma } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma, prismaRoot } from '../../config/database';
import { ApiError } from '../../utils/api-error';
import { writeAudit } from '../../utils/audit';
import type {
  CreateEmployeeInput,
  ListEmployeesQuery,
  UpdateEmployeeInput,
} from './dto/employees.dto';

export interface EmployeeDto {
  id: string;
  branchId: string;
  branch: { id: string; code: string; name: string };
  userId: string | null;
  user: { id: string; email: string; username: string; role: CompanyRole } | null;
  identification: string | null;
  firstName: string;
  lastName: string;
  position: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

const EMPLOYEE_INCLUDE = {
  branch: { select: { id: true, code: true, name: true } },
  user: { select: { id: true, email: true, username: true, role: true } },
} as const;

type EmployeeWithRelations = Prisma.EmployeeGetPayload<{
  include: typeof EMPLOYEE_INCLUDE;
}>;

function toEmployeeDto(employee: EmployeeWithRelations): EmployeeDto {
  return {
    id: employee.id,
    branchId: employee.branchId,
    branch: employee.branch,
    userId: employee.userId,
    user: employee.user,
    identification: employee.identification,
    firstName: employee.firstName,
    lastName: employee.lastName,
    position: employee.position,
    isActive: employee.isActive,
    createdAt: employee.createdAt.toISOString(),
    updatedAt: employee.updatedAt.toISOString(),
  };
}

async function assertBranchInCompany(companyId: string, branchId: string) {
  const branch = await prisma.branch.findFirst({
    where: { id: branchId, companyId, deletedAt: null },
    select: { id: true, code: true, name: true },
  });
  if (!branch) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'La rama/sucursal seleccionada no pertenece a esta empresa o no existe.',
      'EMPLOYEE_BRANCH_NOT_FOUND'
    );
  }
  return branch;
}

async function assertAssignableUser(
  companyId: string,
  userId: string,
  excludeEmployeeId?: string
): Promise<void> {
  const user = await prismaRoot.user.findFirst({
    where: { id: userId, deletedAt: null },
    include: {
      memberships: {
        where: { companyId, status: 'ACTIVE' },
        select: { id: true },
      },
    },
  });
  if (!user) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Usuario no encontrado.', 'USER_NOT_FOUND');
  }
  if (user.companyId !== companyId && user.memberships.length === 0) {
    throw new ApiError(
      StatusCodes.BAD_REQUEST,
      'El usuario no pertenece a esta empresa.',
      'EMPLOYEE_USER_NOT_IN_COMPANY'
    );
  }

  const existing = await prismaRoot.employee.findUnique({
    where: { userId },
    select: { id: true, deletedAt: true },
  });
  if (existing && existing.id !== excludeEmployeeId) {
    if (!existing.deletedAt) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        'Ese usuario ya está vinculado a otro empleado.',
        'EMPLOYEE_USER_ALREADY_LINKED'
      );
    }
    await prismaRoot.employee.update({
      where: { id: existing.id },
      data: { userId: null },
    });
  }
}

export async function listEmployees(
  companyId: string,
  query: ListEmployeesQuery
): Promise<EmployeeDto[]> {
  const employees = await prisma.employee.findMany({
    where: {
      deletedAt: null,
      branch: { companyId, deletedAt: null },
      ...(query.branchId ? { branchId: query.branchId } : {}),
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.search
        ? {
            OR: [
              { firstName: { contains: query.search, mode: 'insensitive' } },
              { lastName: { contains: query.search, mode: 'insensitive' } },
              { identification: { contains: query.search, mode: 'insensitive' } },
              { position: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    include: EMPLOYEE_INCLUDE,
    orderBy: [{ createdAt: 'desc' }],
  });

  return employees.map(toEmployeeDto);
}

export async function getEmployeeById(companyId: string, id: string): Promise<EmployeeDto> {
  const employee = await prisma.employee.findFirst({
    where: {
      id,
      deletedAt: null,
      branch: { companyId, deletedAt: null },
    },
    include: EMPLOYEE_INCLUDE,
  });
  if (!employee) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Empleado no encontrado.', 'EMPLOYEE_NOT_FOUND');
  }
  return toEmployeeDto(employee);
}

export async function createEmployee(
  actor: AuthUser,
  input: CreateEmployeeInput
): Promise<EmployeeDto> {
  const branch = await assertBranchInCompany(actor.companyId, input.branchId);
  if (input.userId) {
    await assertAssignableUser(actor.companyId, input.userId);
  }

  const created = await prisma.$transaction((tx) =>
    tx.employee.create({
      data: {
        branchId: branch.id,
        userId: input.userId ?? null,
        firstName: input.firstName.trim(),
        lastName: input.lastName.trim(),
        identification: input.identification ?? null,
        position: input.position ?? null,
        isActive: input.isActive ?? true,
      },
      include: EMPLOYEE_INCLUDE,
    })
  );

  await writeAudit({
    companyId: actor.companyId,
    userId: actor.id,
    action: 'employee.create',
    entity: 'Employee',
    entityId: created.id,
    newValues: {
      branchId: created.branchId,
      firstName: created.firstName,
      lastName: created.lastName,
    },
  });

  return toEmployeeDto(created);
}

export async function updateEmployee(
  actor: AuthUser,
  id: string,
  input: UpdateEmployeeInput
): Promise<EmployeeDto> {
  const current = await prisma.employee.findFirst({
    where: {
      id,
      deletedAt: null,
      branch: { companyId: actor.companyId, deletedAt: null },
    },
  });
  if (!current) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Empleado no encontrado.', 'EMPLOYEE_NOT_FOUND');
  }

  if (input.branchId !== undefined) {
    await assertBranchInCompany(actor.companyId, input.branchId);
  }
  if (input.userId !== undefined && input.userId !== null) {
    await assertAssignableUser(actor.companyId, input.userId, current.id);
  }

  const updated = await prisma.$transaction((tx) =>
    tx.employee.update({
      where: { id: current.id },
      data: {
        ...(input.branchId !== undefined ? { branchId: input.branchId } : {}),
        ...(input.firstName !== undefined ? { firstName: input.firstName.trim() } : {}),
        ...(input.lastName !== undefined ? { lastName: input.lastName.trim() } : {}),
        ...(input.identification !== undefined ? { identification: input.identification } : {}),
        ...(input.position !== undefined ? { position: input.position } : {}),
        ...(input.userId !== undefined ? { userId: input.userId } : {}),
        ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
      },
      include: EMPLOYEE_INCLUDE,
    })
  );

  await writeAudit({
    companyId: actor.companyId,
    userId: actor.id,
    action: 'employee.update',
    entity: 'Employee',
    entityId: updated.id,
    newValues: input,
  });

  return toEmployeeDto(updated);
}

export async function deleteEmployee(actor: AuthUser, id: string): Promise<{ id: string }> {
  const current = await prisma.employee.findFirst({
    where: {
      id,
      deletedAt: null,
      branch: { companyId: actor.companyId, deletedAt: null },
    },
    select: { id: true },
  });
  if (!current) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Empleado no encontrado.', 'EMPLOYEE_NOT_FOUND');
  }

  await prisma.employee.update({
    where: { id: current.id },
    data: { deletedAt: new Date(), isActive: false, userId: null },
  });

  await writeAudit({
    companyId: actor.companyId,
    userId: actor.id,
    action: 'employee.delete',
    entity: 'Employee',
    entityId: current.id,
  });

  return { id: current.id };
}
