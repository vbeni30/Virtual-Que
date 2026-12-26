# Notification manual test checklist

Use this after changing push, Telegram, SMS, or host desk code. Most flows need **HTTPS** (or localhost) and a running app with Supabase migrations applied.

## Prerequisites

| Item | Notes |
|------|--------|
| Env | Copy `.env.local.example` → `.env.local`. Set Supabase URL/keys, `VAPID_*`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `TELEGRAM_BOT_TOKEN`, `NEXT_PUBLIC_TELEGRAM_BOT_USERNAME`, optional `SMS_ENABLED=true`. |
| Telegram webhook | Public HTTPS URL + `pnpm telegram:webhook` (see `docs/telegram.md`). |
| Host account | Signed-in staff at `/host`. |
| Guest URL | `/q/<slug>` from the desk “Guest link”. |
| Verification | Supabase **Table Editor** → `events` (types like `push_sent`, `telegram_failed`) and `notify_channels` (per-ticket rows). Host desk **Alerts** column shows connected channels (green icons). |

---

## 1. Android Chrome — push while locked

**Goal:** Join, enable alerts, lock phone, host **Notify** → notification appears and vibrates.

| Step | Action |
|------|--------|
| 1 | On Android Chrome, open guest link, join the line. |
| 2 | On the ticket page, tap **Turn on alerts** and accept the permission prompt. |
| 3 | Confirm host desk shows a **green bell** (push) for that ticket. |
| 4 | Lock the phone (screen off). |
| 5 | On host desk, tap **Notify** for that guest. |

**Expected**

- Notification title/body matches venue language (table vs turn copy).
- Device vibrates (pattern from `public/sw.js`: 300/100/…).
- Tapping the notification opens the ticket page.
- `events` row: `push_sent` for that `ticket_id`.

**If it fails**

- Permission denied → site settings → allow notifications.
- No bell on host → check `notify_channels` row `kind = push`; guest must complete **Turn on alerts**.
- No delivery → confirm VAPID keys match; server logs for `notify push failed`.

---

## 2. iPhone Safari — Home Screen + ticket recovery

**Goal:** Install guide visible, Add to Home Screen, ticket survives handoff, push from installed app.

| Step | Action |
|------|--------|
| 1 | iPhone Safari: join line (ticket page loads). |
| 2 | Before installing: **Turn on alerts** should show the **iOS install guide** (Share → Add to Home Screen). |
| 3 | Add to Home Screen (manifest `start_url` is `/r/<secret_token>`). |
| 4 | Open the **Home Screen icon** (standalone). App should land on ticket via `claimTicket` → `/q/.../t/...`. |
| 5 | Enable alerts from the installed app; host shows green bell. |
| 6 | Host taps **Notify**. |

**Expected**

- Ticket position/status unchanged after handoff (same queue entry).
- Push works from standalone mode when permission granted.
- `push_sent` in `events`.

**If it fails**

- 404 on open from icon → ticket `secret_token` missing or ticket no longer `waiting`/`notified`.
- No install guide → must be Safari, not already standalone (`display-mode: standalone`).

---

## 3. Telegram — Notify + almost your turn

**Goal:** Connect bot, **Notify** message; at queue position **2**, “Almost your turn” once.

| Step | Action |
|------|--------|
| 1 | Guest ticket page → connect Telegram (`t.me/<bot>?start=<secret_token>`). |
| 2 | Host desk: **green Telegram icon** for that ticket. |
| 3 | Host taps **Notify**. |

**Expected (Notify)**

- Telegram message with ready text + **On my way** button.
- `telegram_sent` in `events`.

| Step | Action |
|------|--------|
| 4 | Add enough guests so the Telegram guest is **2nd** in line (`get_my_position` = 2). |
| 5 | Change queue ahead of them (notify/seat/no-show another guest) so position updates. |

**Expected (almost turn)**

- One “almost your turn” Telegram per ticket.
- `telegram_almost_sent` in `events` (not repeated on further queue moves).

---

## 4. Two guests, different channels

**Goal:** Only the notified guest receives anything.

| Step | Action |
|------|--------|
| 1 | Guest A: enable **push** only. |
| 2 | Guest B: connect **Telegram** only (optional: Guest C with **SMS** if `SMS_ENABLED=true`). |
| 3 | Host taps **Notify** for **Guest A only**. |

**Expected**

- A gets push (and/or their channels only); B/C get nothing.
- `events`: `push_sent` / `telegram_sent` / `sms_sent` only for A’s `ticket_id`.

Repeat **Notify** for B; A should not get a second ready notification unless you notify A again.

---

## 5. Broken Telegram (wrong bot token)

**Goal:** Other channels still send; failure is recorded.

| Step | Action |
|------|--------|
| 1 | Guest with **Telegram + push** connected. |
| 2 | Set invalid `TELEGRAM_BOT_TOKEN`, restart server. |
| 3 | Host taps **Notify**. |

**Expected**

- Push still delivers (`push_sent`).
- `telegram_failed` for that ticket (server log: `notify telegram failed`).
- Host **Notify** action succeeds (status → notified).

Restore the real token after the test.

---

## 6. Expired push subscription (HTTP 410)

**Goal:** Stale subscription removed; notify still completes for other channels.

| Step | Action |
|------|--------|
| 1 | Guest with push enabled; note `notify_channels.id` for `kind = push`. |
| 2 | Invalidate subscription (new browser profile, revoke in Chrome site settings and re-subscribe elsewhere, or corrupt `endpoint` in DB for test). |
| 3 | Host taps **Notify**. |

**Expected**

- `push_failed` event.
- Row deleted from `notify_channels` when provider returns **404** or **410** (`lib/notify/push.ts`).
- Host desk bell turns **off** after refresh (realtime on `notify_channels`).

---

## 7. SMS (optional)

When `SMS_ENABLED=true`:

| Step | Action |
|------|--------|
| 1 | Join with valid `09…` / `07…` number. |
| 2 | Host shows green **SMS** icon. |
| 3 | Host **Notify** once. |

**Expected:** Console log from `SMS_PROVIDER=console`; single `sms_sent`; second notify does not send another SMS.

---

## Host desk — channel indicators

| Icon | Channel |
|------|---------|
| Bell | Web push |
| Paper plane | Telegram |
| Message bubble | SMS |

Dim = not connected; green = row in `notify_channels` for that ticket. Updates live when guests connect/disconnect (realtime).

---

## Quick SQL checks (Supabase SQL editor)

```sql
-- Latest notify outcomes for a ticket
select type, created_at from events
where ticket_id = '<ticket-uuid>'
  and (type like '%_sent' or type like '%_failed')
order by created_at desc;

-- Connected channels
select kind, endpoint from notify_channels
where ticket_id = '<ticket-uuid>';
```

---

## Automated smoke (repo)

```bash
npx tsc --noEmit
npx tsx --test lib/sms/phone.test.ts
```

Run these before shipping notification changes; they do not replace device tests above.