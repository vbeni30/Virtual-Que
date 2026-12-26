export {};

/**
 * Register the Telegram bot webhook (run after ngrok or deploy URL is ready).
 *
 * Usage:
 *   WEBHOOK_BASE_URL=https://abc123.ngrok-free.app \
 *   TELEGRAM_BOT_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... \
 *   npx tsx scripts/set-telegram-webhook.ts
 */

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const base = process.env.WEBHOOK_BASE_URL?.replace(/\/$/, "");

if (!token || !secret || !base) {
  console.error(
    "Set TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, and WEBHOOK_BASE_URL (public https origin).",
  );
  process.exit(1);
}

const webhookUrl = `${base}/api/telegram/webhook`;

const response = await fetch(`https://api.telegram.org/bot${token}/setWebhook`, {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({
    url: webhookUrl,
    secret_token: secret,
    allowed_updates: ["message", "callback_query"],
  }),
});

const body = (await response.json()) as { ok: boolean; description?: string };
if (!body.ok) {
  console.error("setWebhook failed:", body.description ?? response.statusText);
  process.exit(1);
}

console.log("Webhook set to", webhookUrl);