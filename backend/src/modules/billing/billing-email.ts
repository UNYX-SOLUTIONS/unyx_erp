import nodemailer, { type Transporter } from 'nodemailer';
import { env } from '../../config/env';
import { logger } from '../../config/logger';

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

export interface DunningEmailParams {
  to: string;
  companyName: string;
  invoiceNumber: string;
  total: number;
  currency: string;
  dueAt: Date;
  stage: number;
}

export async function sendDunningEmail(params: DunningEmailParams): Promise<boolean> {
  const mailer = getTransporter();
  if (!mailer) {
    logger.warn(
      { companyName: params.companyName, invoiceNumber: params.invoiceNumber },
      'SMTP no configurado: recordatorio de cobro no enviado'
    );
    return false;
  }

  const amount = new Intl.NumberFormat('es-EC', {
    style: 'currency',
    currency: params.currency,
  }).format(params.total);
  const dueText = params.dueAt.toISOString().slice(0, 10);

  try {
    await mailer.sendMail({
      from: env.SMTP_FROM,
      to: params.to,
      subject: `Recordatorio de pago ${params.invoiceNumber} - ${params.companyName}`,
      text: [
        `Hola,`,
        '',
        `La factura ${params.invoiceNumber} de ${params.companyName} por ${amount} está pendiente.`,
        `Fecha de vencimiento: ${dueText}.`,
        `Recordatorio ${params.stage} de 3.`,
        '',
        'Si ya realizaste el pago, ignora este mensaje.',
      ].join('\n'),
      html: `
        <div style="font-family:Arial,sans-serif;max-width:560px;color:#0f172a">
          <h2 style="margin:0 0 12px">Recordatorio de pago</h2>
          <p>La factura <strong>${escapeHtml(params.invoiceNumber)}</strong> de
            <strong>${escapeHtml(params.companyName)}</strong> por <strong>${escapeHtml(amount)}</strong>
            está pendiente.</p>
          <p>Fecha de vencimiento: <strong>${escapeHtml(dueText)}</strong>.</p>
          <p style="color:#64748b">Recordatorio ${params.stage} de 3.</p>
          <p style="color:#64748b">Si ya realizaste el pago, ignora este mensaje.</p>
        </div>
      `,
    });
    return true;
  } catch (error) {
    logger.error(
      { err: error, invoiceNumber: params.invoiceNumber },
      'No se pudo enviar el recordatorio de cobro'
    );
    return false;
  }
}
