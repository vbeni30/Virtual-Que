export const locales = ["en", "am"] as const;

export type AppLocale = (typeof locales)[number];

export const defaultLocale: AppLocale = "en";

export const LOCALE_COOKIE = "vq_locale";

export function isAppLocale(value: string | undefined | null): value is AppLocale {
  return value === "en" || value === "am";
}