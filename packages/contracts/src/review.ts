import { z } from 'zod';
import { ReviewActionSchema, ReviewDispositionSchema } from './enums';

export const ReviewInputSchema = z.strictObject({
  disposition: ReviewDispositionSchema,
  action: ReviewActionSchema,
  note: z.string().max(2000).default(''),
});
export type ReviewInput = z.infer<typeof ReviewInputSchema>;

export const ReviewSchema = z.object({
  id: z.string(),
  findingId: z.string(),
  runId: z.string(),
  revision: z.number().int().min(1),
  disposition: ReviewDispositionSchema,
  action: ReviewActionSchema,
  note: z.string(),
  createdAt: z.string(),
});
export type Review = z.infer<typeof ReviewSchema>;
