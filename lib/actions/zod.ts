import type { z } from "zod";

export function zodErrorKey(error: z.ZodError, fallback = "checkAgain") {
  return error.issues[0]?.message ?? fallback;
}