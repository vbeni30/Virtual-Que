import "server-only";

import { smsProviderName } from "@/lib/sms/config";
import { consoleSmsProvider } from "@/lib/sms/providers/console";
import { ethiopianGatewayProvider } from "@/lib/sms/providers/ethiopian-gateway";
import type { SmsProvider } from "@/lib/sms/providers/types";

function provider(): SmsProvider {
  const name = smsProviderName();
  if (name === "console") return consoleSmsProvider;
  if (name === "ethiopian-gateway") return ethiopianGatewayProvider;
  throw new Error(`Unknown SMS_PROVIDER: ${name}`);
}

export async function sendSms(to: string, text: string) {
  await provider().send(to, text);
}