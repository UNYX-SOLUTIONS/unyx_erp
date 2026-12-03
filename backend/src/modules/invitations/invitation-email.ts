import nodemailer, { type Transporter } from 'nodemailer';
import type { CompanyRole } from '@prisma/client';
import { env } from '../../config/env';
import { logger } from '../../config/logger';

const ROLE_LABELS: Record<CompanyRole, string> = {
  OWNER: 'Propietario',
  ADMIN: 'Administrador',
  MEMBER: 'Miembro',
};

let transporter: Transporter | null | undefined;

function getTransporter(): Transporter | null {
  if (transporter !== undefined) {
    return transporter;
  }
  if (!env.SMTP_HOST) {
    transporter = null;
    return transporter;
  }
  transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    ...(env.SMTP_USER && env.SMTP_PASS
      ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } }
      : {}),
  });
  return transporter;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function buildInvitationUrl(token: string): string {
  const base = env.APP_PUBLIC_URL.replace(/\/+$/, '');
  return `${base}/register?invite=${encodeURIComponent(token)}`;
}

export interface InvitationEmailParams {
  to: string;
  companyName: string;
  inviterName: string;
  role: CompanyRole;
  inviteUrl: string;
  expiresAt: Date;
}

export async function sendInvitationEmail(
  params: InvitationEmailParams
): Promise<{ delivered: boolean }> {
  const transport = getTransporter();
  if (!transport) {
    logger.warn(
      { to: params.to, inviteUrl: params.inviteUrl },
      'SMTP no configurado: la invitación se generó pero no se envió por correo'
    );
    return { delivered: false };
  }

  const roleLabel = ROLE_LABELS[params.role];
  const expires = params.expiresAt.toLocaleString('es-EC', { timeZone: 'America/Guayaquil' });
  const safeCompany = escapeHtml(params.companyName);
  const safeInviter = escapeHtml(params.inviterName);
  const safeUrl = escapeHtml(params.inviteUrl);

  try {
    await transport.sendMail({
      from: env.SMTP_FROM,
      to: params.to,
      subject: `Invitación a ${params.companyName} - Unyx ERP`,
      text: [
        `${params.inviterName} te invita a unirte a ${params.companyName} en Unyx ERP.`,
        '',
        `Rol asignado: ${roleLabel}`,
        `Enlace de invitación: ${params.inviteUrl}`,
        `La invitación expira el ${expires}.`,
        '',
        `Si ya tienes una cuenta en Unyx ERP, inicia sesión con ${params.to} para aceptarla.`,
        'Si no esperabas esta invitación, puedes ignorar este correo.',
      ].join('\n'),
      html: `
        <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;color:#0f172a">
          <h2 style="margin:0 0 12px">Invitación a ${safeCompany}</h2>
          <p><strong>${safeInviter}</strong> te invita a unirte a <strong>${safeCompany}</strong> en Unyx ERP.</p>
          <p>Rol asignado: <strong>${roleLabel}</strong></p>
          <p style="margin:24px 0">
            <a href="${safeUrl}" style="background:#1d4ed8;color:#ffffff;padding:12px 20px;border-radius:8px;text-decoration:none;display:inline-block">
              Aceptar invitación
            </a>
          </p>
          <p style="font-size:13px;color:#64748b">La invitación expira el ${expires}.</p>
          <p style="font-size:13px;color:#64748b">Si ya tienes una cuenta en Unyx ERP, inicia sesión con <strong>${escapeHtml(params.to)}</strong> para aceptarla.</p>
          <p style="font-size:13px;color:#64748b">Si no esperabas esta invitación, puedes ignorar este correo.</p>
        </div>
      `,
    });
    return { delivered: true };
  } catch (error) {
    logger.error({ err: error, to: params.to }, 'No se pudo enviar el email de invitación');
    return { delivered: false };
  }
}
