import type { SmsProvider } from "@/lib/sms/providers/types";

/**
 * TODO(ethiopia-gateway): Connect a local SMS aggregator (e.g. Kifiya, AfroMessage, etc.).
 * - Add env vars for API URL, API key, sender id
 * - Map errors to retries / invalid number handling
 */
export const ethiopianGatewayProvider: SmsProvider = {
  async send(_to, _text) {
    throw new Error("Ethiopian SMS gateway is not configured yet");
  },
};