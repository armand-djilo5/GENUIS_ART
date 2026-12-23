import { z } from "zod";

export const guestFeedbackSchema = z.object({
  guestToken: z.string().uuid(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
});
