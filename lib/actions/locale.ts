"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";

import { LOCALE_COOKIE, type AppLocale, isAppLocale } from "@/i18n/config";

export async function setLocale(locale: string) {
  if (!isAppLocale(locale)) return;

  const store = await cookies();
  store.set(LOCALE_COOKIE, locale, {
    path: "/",
    maxAge: 60 * 60 * 24 * 365,
    sameSite: "lax",
  });

  revalidatePath("/", "layout");
}

export async function readLocaleCookie(): Promise<AppLocale | null> {
  const store = await cookies();
  const value = store.get(LOCALE_COOKIE)?.value;
  return isAppLocale(value) ? value : null;
}