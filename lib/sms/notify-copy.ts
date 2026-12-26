import "server-only";

import am from "@/messages/am.json";
import en from "@/messages/en.json";
import type { AppLocale } from "@/i18n/config";
import { businessLanguageToLocale } from "@/lib/locale";
import { isTurnVenue } from "@/lib/venue-copy";

const SMS_MAX = 70;

function guestLocale(language: string | null | undefined): AppLocale {
  return businessLanguageToLocale(language ?? "en");
}

function truncate(text: string, max: number) {
  const chars = [...text];
  if (chars.length <= max) return text;
  if (max <= 1) return "…";
  return `${chars.slice(0, max - 1).join("")}…`;
}

/** Ready SMS for Notify — must fit one GSM/UCS2 segment (≤70 chars for Amharic). */
export function smsReadyText(
  language: string | null | undefined,
  businessType: string,
  businessName: string,
) {
  const locale = guestLocale(language);
  const g = locale === "am" ? am.guest : en.guest;
  const template = isTurnVenue(businessType) ? g.smsReadyTurn : g.smsReadyTable;
  const name = truncate(businessName.trim(), 24);
  const body = template.replace("{businessName}", name);
  return truncate(body, SMS_MAX);
}