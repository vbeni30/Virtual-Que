# Telegram alerts (local dev)

Telegram needs a **public HTTPS** URL for the bot webhook. On your machine, use [ngrok](https://ngrok.com/) (or similar) to tunnel to the Next.js dev server.

## Setup

1. Create a bot with [@BotFather](https://t.me/BotFather). Copy the bot token and username.
2. Add to `.env.local`:

   ```env
   TELEGRAM_BOT_TOKEN=
   TELEGRAM_BOT_USERNAME=your_bot_without_at
   TELEGRAM_WEBHOOK_SECRET=pick_a_long_random_string
   NEXT_PUBLIC_TELEGRAM_BOT_USERNAME=your_bot_without_at
   ```

3. Start the app (e.g. `pnpm dev` on port 3000).
4. Start ngrok:

   ```bash
   ngrok http 3000
   ```

5. Register the webhook (use the **https** ngrok URL, no trailing slash):

   ```bash
   WEBHOOK_BASE_URL=https://YOUR_SUBDOMAIN.ngrok-free.app \
   TELEGRAM_BOT_TOKEN=... \
   TELEGRAM_WEBHOOK_SECRET=... \
   npx tsx scripts/set-telegram-webhook.ts
   ```

6. On the guest **ticket** page, tap **Notify me on Telegram**, open the bot, and press **Start**.

## Notes

- Telegram sends `X-Telegram-Bot-Api-Secret-Token`; it must match `TELEGRAM_WEBHOOK_SECRET`.
- `/start <secret_token>` links the chat to the ticket (`notify_channels` row).
- When the host taps **Notify**, Telegram gets the ready message and an **I'm on my way** button; the host desk shows **On their way** after the guest taps it.
- Guests at **position 2** get one **Almost your turn** Telegram message per ticket.