import type { Request, Response } from 'express';
import { sendSuccess } from '../../utils/api-response';
import { asyncHandler } from '../../utils/async-handler';
import * as webhookService from './billing-webhook-service';
import type { BillingWebhookEventInput } from './billing-schema';

export const handleWebhook = asyncHandler(async (req: Request, res: Response) => {
  const signatureHeader = req.headers['x-unyx-signature'];
  const signature = Array.isArray(signatureHeader) ? signatureHeader[0] : signatureHeader;

  const result = await webhookService.processBillingWebhook({
    provider: req.params.provider as string,
    payload: req.body as BillingWebhookEventInput,
    rawBody: req.rawBody,
    signature,
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });

  sendSuccess(res, result);
});
