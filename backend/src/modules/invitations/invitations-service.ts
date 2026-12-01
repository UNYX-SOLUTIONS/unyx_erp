import { StatusCodes } from 'http-status-codes';
import type { CompanyRole, Invitation } from '@prisma/client';
import { prisma } from '../../config/database';
import { ApiError } from '../../utils/api-error';
import { writeAudit } from '../../utils/audit';
import { assertCanInviteUser } from '../billing/plan-limits';
import { buildInvitationUrl, sendInvitationEmail } from './invitation-email';
import {
  createInvitationToken,
  getRoleNameForCompanyRole,
} from '../auth/auth-service';
import type { CreateInvitationInput } from './invitations-schema';

export interface InvitationDto {
  id: string;
  email: string;
  role: CompanyRole;
  token: string;
  inviteUrl: string;
  expiresAt: string;
  createdAt: string;
  expired: boolean;
}

export interface CreateInvitationResult {
  invitation: InvitationDto;
  emailDelivered: boolean;
  existingAccount: boolean;
}

function toInvitationDto(invitation: Invitation): InvitationDto {
  return {
    id: invitation.id,
    email: invitation.email,
    role: invitation.role,
    token: invitation.token,
    inviteUrl: buildInvitationUrl(invitation.token),
    expiresAt: invitation.expiresAt.toISOString(),
    createdAt: invitation.createdAt.toISOString(),
    expired: invitation.expiresAt.getTime() <= Date.now(),
  };
}

export async function listInvitations(companyId: string): Promise<InvitationDto[]> {
  const invitations = await prisma.invitation.findMany({
    where: { companyId },
    orderBy: { createdAt: 'desc' },
  });
  return invitations.map(toInvitationDto);
}

export async function createInvitation(
  actor: AuthUser,
  input: CreateInvitationInput
): Promise<CreateInvitationResult> {
  if (input.role === 'OWNER' && !actor.isOwner) {
    throw new ApiError(
      StatusCodes.FORBIDDEN,
      'Solo el propietario de la empresa puede invitar con rol Propietario',
      'INVITATION_ROLE_FORBIDDEN'
    );
  }

  const existingUser = await prisma.user.findUnique({ where: { email: input.email } });
  if (existingUser) {
    if (existingUser.id === actor.id) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        'No puedes invitarte a ti mismo al espacio de trabajo',
        'INVITATION_SELF'
      );
    }
    if (!existingUser.isActive || existingUser.deletedAt) {
      throw new ApiError(
        StatusCodes.CONFLICT,
        'La cuenta asociada a este email no está disponible',
        'INVITATION_USER_UNAVAILABLE'
      );
    }
    const existingMembership = await prisma.membership.findUnique({
      where: {
        userId_companyId: { userId: existingUser.id, companyId: actor.companyId },
      },
      select: { status: true },
    });
    if (existingMembership?.status === 'ACTIVE') {
      throw new ApiError(
        StatusCodes.CONFLICT,
        'El usuario ya pertenece a este espacio de trabajo',
        'INVITATION_ALREADY_MEMBER'
      );
    }
  }

  await assertCanInviteUser(prisma, actor.companyId, input.email);

  const roleName = getRoleNameForCompanyRole(input.role);
  const role = await prisma.role.findUnique({
    where: { companyId_name: { companyId: actor.companyId, name: roleName } },
    select: { id: true },
  });
  if (!role) {
    throw new ApiError(
      StatusCodes.CONFLICT,
      'Los roles del espacio de trabajo no están listos. Intenta nuevamente.',
      'COMPANY_ROLES_MISSING'
    );
  }

  const { token, expiresAt } = createInvitationToken();
  const invitation = await prisma.invitation.upsert({
    where: { companyId_email: { companyId: actor.companyId, email: input.email } },
    update: { role: input.role, roleId: role.id, token, expiresAt },
    create: {
      companyId: actor.companyId,
      email: input.email,
      role: input.role,
      roleId: role.id,
      token,
      expiresAt,
    },
  });

  const [company, inviter] = await Promise.all([
    prisma.company.findUnique({ where: { id: actor.companyId } }),
    prisma.user.findUnique({ where: { id: actor.id } }),
  ]);
  if (!company) {
    throw new ApiError(StatusCodes.NOT_FOUND, 'Empresa no encontrada', 'COMPANY_NOT_FOUND');
  }

  const inviteUrl = buildInvitationUrl(invitation.token);
  const { delivered } = await sendInvitationEmail({
    to: invitation.email,
    companyName: company.name,
    inviterName: `${inviter?.firstName ?? 'Un administrador'} ${inviter?.lastName ?? ''}`.trim(),
    role: invitation.role,
    inviteUrl,
    expiresAt: invitation.expiresAt,
  });

  await writeAudit({
    companyId: actor.companyId,
    userId: actor.id,
    action: 'auth.invitation.create',
    entity: 'Invitation',
    entityId: invitation.id,
    newValues: { email: invitation.email, role: invitation.role },
  });

  return {
    invitation: toInvitationDto(invitation),
    emailDelivered: delivered,
    existingAccount: Boolean(existingUser),
  };
}

export async function revokeInvitation(actor: AuthUser, id: string): Promise<void> {
  const result = await prisma.invitation.deleteMany({
    where: { id, companyId: actor.companyId },
  });
  if (result.count === 0) {
    throw new ApiError(
      StatusCodes.NOT_FOUND,
      'Invitación no encontrada',
      'INVITATION_NOT_FOUND'
    );
  }
  await writeAudit({
    companyId: actor.companyId,
    userId: actor.id,
    action: 'auth.invitation.revoke',
    entity: 'Invitation',
    entityId: id,
  });
}
