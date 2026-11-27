import { z } from 'zod';

export const kommoLeadSearchQuerySchema = z.object({
  query: z.string().trim().min(2, 'La búsqueda debe tener al menos 2 caracteres').max(120),
  limit: z.coerce.number().int().min(1).max(50).optional(),
});

export const kommoLeadIdParamSchema = z.object({
  id: z.coerce.number().int().positive(),
});

export type KommoLeadSearchQuery = z.infer<typeof kommoLeadSearchQuerySchema>;
