import type { AppLocale } from "@/i18n/config";
import { defaultLocale, isAppLocale } from "@/i18n/config";

export function localeFromAcceptLanguage(header: string | null): AppLocale {
  if (!header) return defaultLocale;

  const prefs = header
    .split(",")
    .map((part) => part.split(";")[0]?.trim().toLowerCase())
    .filter(Boolean);

  if (prefs.some((pref) => pref === "am" || pref.startsWith("am-"))) return "am";
  return defaultLocale;
}

export function businessLanguageToLocale(language: string | null | undefined): AppLocale {
  return language === "am" ? "am" : defaultLocale;
}

export function resolveLocaleCookie(
  cookieValue: string | undefined,
  fallback: AppLocale,
): AppLocale {
  if (isAppLocale(cookieValue)) return cookieValue;
  return fallback;
}