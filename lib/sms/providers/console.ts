import type { SmsProvider } from "@/lib/sms/providers/types";

export const consoleSmsProvider: SmsProvider = {
  async send(to, text) {
    console.info("[sms:console]", { to, text, length: [...text].length });
  },
};