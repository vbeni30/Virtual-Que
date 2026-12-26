import type { AppLocale } from "@/i18n/config";

const minuteFormatters = new Map<AppLocale, Intl.NumberFormat>();

function minuteFormatter(locale: AppLocale) {
  let fmt = minuteFormatters.get(locale);
  if (!fmt) {
    fmt = new Intl.NumberFormat(locale, {
      style: "unit",
      unit: "minute",
      unitDisplay: "short",
    });
    minuteFormatters.set(locale, fmt);
  }
  return fmt;
}

export function formatWaitMinutes(locale: AppLocale, minutes: number) {
  return minuteFormatter(locale).format(Math.max(0, Math.round(minutes)));
}

export function formatPartySize(locale: AppLocale, size: number) {
  return new Intl.NumberFormat(locale).format(size);
}