import am from "@/messages/am.json";
import en from "@/messages/en.json";
import type { AppLocale } from "@/i18n/config";
import { businessLanguageToLocale } from "@/lib/locale";
import { isTurnVenue } from "@/lib/venue-copy";

function guestLocale(language: string | null | undefined): AppLocale {
  return businessLanguageToLocale(language ?? "en");
}

function guestCopy(locale: AppLocale) {
  return locale === "am" ? am.guest : en.guest;
}

export function telegramStartWelcome(
  language: string | null | undefined,
  businessName: string,
  position: number,
) {
  const g = guestCopy(guestLocale(language));
  return g.telegramStartWelcome
    .replace("{businessName}", businessName)
    .replace("{position}", String(position));
}

export function telegramStartInvalid(language: string | null | undefined) {
  return guestCopy(guestLocale(language)).telegramStartInvalid;
}

export function telegramStartFinished(language: string | null | undefined) {
  return guestCopy(guestLocale(language)).telegramStartFinished;
}

export function telegramReadyText(
  language: string | null | undefined,
  businessType: string,
  businessName: string,
) {
  const g = guestCopy(guestLocale(language));
  const title = isTurnVenue(businessType) ? g.readyTurn : g.readyTable;
  return `${title}\n${businessName}`;
}

export function telegramAlmostTurn(
  language: string | null | undefined,
  businessName: string,
) {
  const g = guestCopy(guestLocale(language));
  return g.telegramAlmostTurn.replace("{businessName}", businessName);
}

export function telegramOnMyWayButton(language: string | null | undefined) {
  return guestCopy(guestLocale(language)).telegramOnMyWay;
}