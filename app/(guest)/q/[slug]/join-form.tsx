"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";

import { joinQueue, type JoinState } from "@/lib/actions/queue";
import { isTicketToken, storageKey } from "@/lib/queue";

export function JoinForm({ slug }: { slug: string }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [partySize, setPartySize] = useState(1);
  const [state, action, pending] = useActionState<JoinState, FormData>(
    joinQueue,
    null,
  );

  useEffect(() => {
    const saved = window.localStorage.getItem(storageKey(slug));
    if (saved && isTicketToken(saved)) {
      router.replace(`/q/${slug}/t/${saved}`);
      return;
    }
    setReady(true);
  }, [router, slug]);

  if (!ready) {
    return <p className="mt-8 text-sm text-muted">Checking your ticket…</p>;
  }

  return (
    <form action={action} className="mt-8 flex flex-col gap-5">
      <input type="hidden" name="slug" value={slug} />
      <input type="hidden" name="partySize" value={partySize} />
      <label className="flex flex-col gap-2 text-sm font-medium">
        Your name
        <input
          name="guestName"
          required
          maxLength={80}
          autoComplete="name"
          defaultValue={state?.guestName ?? ""}
          className="h-12 rounded-2xl border border-line bg-card px-4 text-base font-normal outline-none focus:border-ink"
        />
      </label>
      <div className="flex items-center justify-between gap-4">
        <span className="text-sm font-medium">Party size</span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="h-11 w-11 rounded-full border border-line bg-card text-lg"
            onClick={() => setPartySize((size) => Math.max(1, size - 1))}
            aria-label="Fewer people"
          >
            −
          </button>
          <span className="w-6 text-center text-lg font-semibold">{partySize}</span>
          <button
            type="button"
            className="h-11 w-11 rounded-full border border-line bg-card text-lg"
            onClick={() => setPartySize((size) => Math.min(20, size + 1))}
            aria-label="More people"
          >
            +
          </button>
        </div>
      </div>
      {state?.error ? (
        <p className="text-sm text-pine-deep" role="alert">
          {state.error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-12 items-center justify-center rounded-full bg-ink px-5 text-sm font-medium text-paper disabled:opacity-50"
      >
        {pending ? "Joining…" : "Join the line"}
      </button>
    </form>
  );
}
