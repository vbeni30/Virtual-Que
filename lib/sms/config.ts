import "server-only";

export function isSmsEnabled() {
  return process.env.SMS_ENABLED === "true";
}

export function smsProviderName() {
  return process.env.SMS_PROVIDER?.trim() || "console";
}