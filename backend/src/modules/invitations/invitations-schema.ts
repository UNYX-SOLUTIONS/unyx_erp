import { z } from 'zod';

export const createInvitationSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  role: z.enum(['OWNER', 'ADMIN', 'MEMBER']).default('MEMBER'),
});

export const invitationIdParamSchema = z.object({
  id: z.string().trim().min(1).max(100),
});

export type CreateInvitationInput = z.infer<typeof createInvitationSchema>;
