"use client";

import { FormEvent, useState } from "react";

import { sendMagicLink } from "@/lib/actions/auth";

export function LoginForm({ localInbox }: { localInbox: boolean }) {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await sendMagicLink(email);
    setPending(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div className="mt-8">
        <p className="text-2xl font-semibold tracking-tight">Check your email</p>
        <p className="mt-3 text-lg leading-7 text-muted">
          We sent a sign-in link to {email}.
        </p>
        {localInbox ? (
          <p className="mt-3 text-base leading-7 text-muted">
            On this local stack the message is in Mailpit at http://127.0.0.1:54324.
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-5">
      <label className="flex flex-col gap-2 text-base font-medium">
        Email
        <input
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          className="h-14 rounded-2xl border border-line bg-card px-4 text-lg font-normal outline-none focus:border-ink"
        />
      </label>
      {error ? (
        <p className="text-base text-pine-deep" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-14 items-center justify-center rounded-full bg-ink px-5 text-base font-medium text-paper disabled:opacity-50"
      >
        {pending ? "Sending…" : "Email me a link"}
      </button>
    </form>
  );
}
