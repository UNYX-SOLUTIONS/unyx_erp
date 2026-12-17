import { Prisma, type Branch } from '@prisma/client';
import { StatusCodes } from 'http-status-codes';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/api-error';
import { writeAudit } from '../../utils/audit';
import type {
  CreateBranchInput,
  ListBranchesQuery,
  UpdateBranchInput,
} from './dto/branches.dto';

export interface BranchDto {
  id: string;
  companyId: string;
  code: string;
  name: string;
  address: string | null;
  phone: string | null;
  email: string | null;
  customFields: Prisma.JsonValue | null;
  isActive: boolean;
  employeesCount: number;
  warehousesCount: number;
  createdAt: string;
  updatedAt: string;
}

const BRANCH_INCLUDE = {
  _count: {
    select: {
      employees: { where: { deletedAt: null } },
      warehouses: { where: { deletedAt: null } },
    },
  },
} as const;

type BranchWithCounts = Branch & {
  _count?: { employees: number; warehouses: number };
};

function toBranchDto(branch: BranchWithCounts): BranchDto {
  return {
    id: branch.id,
    companyId: branch.companyId,
    code: branch.code,
    name: branch.name,
    address: branch.address,
    phone: branch.phone,
    email: branch.email,
    customFields: branch.customFields,
    isActive: branch.isActive,
    employeesCount: branch._count?.employees ?? 0,
    warehousesCount: branch._count?.warehouses ?? 0,
    createdAt: branch.createdAt.toISOString(),
    updatedAt: branch.updatedAt.toISOString(),
  };
}

function toJsonInput(
  value: Record<string, unknown> | null | undefined
): Prisma.NullableJsonNullValueInput | Prisma.InputJsonValue | undefined {
  if (value === undefined) {
    return undefined;
  }
  if (value === null) {
    return Prisma.JsonNull;
  }
  return value as Prisma.InputJsonValue;
}

async function ensureUniqueCode(
  companyId: string,
  code: string,
  excludeBranchId?: string
): Promise<void> {
  const duplicate = await prisma.branch.findUnique({
    where: { companyId_code: { companyId, code } },
    select: { id: true },
  });
  if (duplicate && duplicate.id !== excludeBranchId) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'Ya existe una rama/sucursal con ese código en esta empresa.',
      'BRANCH_CODE_EXISTS'
    );
  }
}

export async function listBranches(
  companyId: string,
  query: ListBranchesQuery
): Promise<BranchDto[]> {
  const branches = await prisma.branch.findMany({
    where: {
      companyId,
      deletedAt: null,
      ...(query.isActive !== undefined ? { isActive: query.isActive } : {}),
      ...(query.search
        ? {
            OR: [
              { code: { contains: query.search, mode: 'insensitive' } },
              { name: { contains: query.search, mode: 'insensitive' } },
              { address: { contains: query.search, mode: 'insensitive' } },
            ],
          }
        : {}),
    },
    include: BRANCH_INCLUDE,
    orderBy: [{ createdAt: 'asc' }],
  });

  return branches.map(toBranchDto);
}

export async function getBranchById(companyId: string, id: string): Promise<BranchDto> {
  const branch = await prisma.branch.findFirst({
    where: { id, companyId, deletedAt: null },
    include: BRANCH_INCLUDE,
  });
  if (!branch) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Rama/sucursal no encontrada.', 'BRANCH_NOT_FOUND');
  }
  return toBranchDto(branch);
}

export async function createBranch(
  actor: AuthUser,
  input: CreateBranchInput
): Promise<BranchDto> {
  const normalizedCode = input.code.trim().toUpperCase();
  await ensureUniqueCode(actor.companyId, normalizedCode);

  const customFields = toJsonInput(input.customFields);

  const created = await prisma.branch.create({
    data: {
      companyId: actor.companyId,
      code: normalizedCode,
      name: input.name.trim(),
      address: input.address ?? null,
      phone: input.phone ?? null,
      email: input.email ?? null,
      ...(customFields !== undefined ? { customFields } : {}),
      isActive: input.isActive ?? true,
    },
    include: BRANCH_INCLUDE,
  });

  await writeAudit({
    companyId: actor.companyId,
    userId: actor.id,
    action: 'branch.create',
    entity: 'Branch',
    entityId: created.id,
    newValues: { code: created.code, name: created.name },
  });

  return toBranchDto(created);
}

export async function updateBranch(
  actor: AuthUser,
  id: string,
  input: UpdateBranchInput
): Promise<BranchDto> {
  const current = await prisma.branch.findFirst({
    where: { id, companyId: actor.companyId, deletedAt: null },
  });
  if (!current) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Rama/sucursal no encontrada.', 'BRANCH_NOT_FOUND');
  }

  const nextCode = input.code !== undefined ? input.code.trim().toUpperCase() : undefined;
  if (nextCode !== undefined && nextCode !== current.code) {
    await ensureUniqueCode(actor.companyId, nextCode, current.id);
  }

  const customFields = toJsonInput(input.customFields);

  const updated = await prisma.branch.update({
    where: { id: current.id },
    data: {
      ...(nextCode !== undefined ? { code: nextCode } : {}),
      ...(input.name !== undefined ? { name: input.name.trim() } : {}),
      ...(input.address !== undefined ? { address: input.address } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(customFields !== undefined ? { customFields } : {}),
      ...(input.isActive !== undefined ? { isActive: input.isActive } : {}),
    },
    include: BRANCH_INCLUDE,
  });

  await writeAudit({
    companyId: actor.companyId,
    userId: actor.id,
    action: 'branch.update',
    entity: 'Branch',
    entityId: updated.id,
    newValues: input,
  });

  return toBranchDto(updated);
}

export async function deleteBranch(actor: AuthUser, id: string): Promise<{ id: string }> {
  const current = await prisma.branch.findFirst({
    where: { id, companyId: actor.companyId, deletedAt: null },
    include: BRANCH_INCLUDE,
  });
  if (!current) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Rama/sucursal no encontrada.', 'BRANCH_NOT_FOUND');
  }

  if (current._count.employees > 0) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'No puedes eliminar una rama que aún tiene empleados asignados.',
      'BRANCH_HAS_EMPLOYEES'
    );
  }
  if (current._count.warehouses > 0) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'No puedes eliminar una rama que aún tiene bodegas asignadas.',
      'BRANCH_HAS_WAREHOUSES'
    );
  }

  await prisma.branch.update({
    where: { id: current.id },
    data: { deletedAt: new Date(), isActive: false },
  });

  await writeAudit({
    companyId: actor.companyId,
    userId: actor.id,
    action: 'branch.delete',
    entity: 'Branch',
    entityId: current.id,
  });

  return { id: current.id };
}
