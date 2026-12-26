"use client";

import { useTranslations } from "next-intl";

import type { ActionResult } from "@/lib/actions/types";

export function useActionErrorMessage() {
  const t = useTranslations("errors");

  return function message(result: ActionResult<unknown> | { ok: false; errorKey: string; errorValues?: Record<string, string | number> }) {
    if (result.ok) return null;
    return t(result.errorKey as Parameters<typeof t>[0], result.errorValues);
  };
}