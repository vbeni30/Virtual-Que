import type { ActionResult } from "@/lib/actions/types";

export type ActionFailure = Extract<ActionResult<never>, { ok: false }>;

export function fail(
  errorKey: string,
  errorValues?: Record<string, string | number>,
): ActionFailure {
  return { ok: false, errorKey, errorValues };
}