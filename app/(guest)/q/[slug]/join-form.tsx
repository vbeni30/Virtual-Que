"use client";

import { useRouter } from "next/navigation";
import { FormEvent, useEffect, useState } from "react";

import { joinQueue } from "@/lib/actions/queue";
import { isUuid, storageKey } from "@/lib/queue";

export function JoinForm({ slug, isOpen }: { slug: string; isOpen: boolean }) {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [partySize, setPartySize] = useState(1);
  const [guestName, setGuestName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const saved = window.localStorage.getItem(storageKey(slug));
    if (saved && isUuid(saved)) {
      router.replace(`/q/${slug}/t/${saved}`);
      return;
    }
    setReady(true);
  }, [router, slug]);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await joinQueue(slug, guestName, partySize);
    if (!result.ok) {
      setPending(false);
      setError(result.error);
      return;
    }
    window.localStorage.setItem(storageKey(slug), result.data.ticketId);
    router.push(`/q/${slug}/t/${result.data.ticketId}`);
  }

  if (!ready) {
    return <p className="mt-8 text-lg text-muted">Checking your ticket…</p>;
  }

  if (!isOpen) {
    return (
      <div className="mt-8">
        <p className="text-3xl font-semibold tracking-tight">Line is closed</p>
        <p className="mt-3 text-lg leading-7 text-muted">
          The counter is not taking new names right now.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-6">
      <label className="flex flex-col gap-2 text-base font-medium">
        Your name
        <input
          name="guestName"
          required
          maxLength={80}
          autoComplete="name"
          value={guestName}
          onChange={(event) => setGuestName(event.target.value)}
          className="h-14 rounded-2xl border border-line bg-card px-4 text-lg font-normal outline-none focus:border-ink"
        />
      </label>
      <div className="flex items-center justify-between gap-4">
        <span className="text-base font-medium">Party size</span>
        <div className="flex items-center gap-3">
          <button
            type="button"
            className="h-14 w-14 rounded-full border border-line bg-card text-2xl disabled:opacity-40"
            onClick={() => setPartySize((size) => Math.max(1, size - 1))}
            disabled={partySize <= 1}
            aria-label="Fewer people"
          >
            −
          </button>
          <span className="w-8 text-center text-2xl font-semibold">{partySize}</span>
          <button
            type="button"
            className="h-14 w-14 rounded-full border border-line bg-card text-2xl disabled:opacity-40"
            onClick={() => setPartySize((size) => Math.min(10, size + 1))}
            disabled={partySize >= 10}
            aria-label="More people"
          >
            +
          </button>
        </div>
      </div>
      {error ? (
        <p className="text-base text-pine-deep" role="alert">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={pending}
        className="inline-flex h-14 w-full items-center justify-center rounded-full bg-ink px-5 text-base font-medium text-paper disabled:opacity-50"
      >
        {pending ? "Joining…" : "Join the line"}
      </button>
    </form>
  );
}
