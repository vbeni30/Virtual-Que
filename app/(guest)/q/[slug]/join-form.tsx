"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { FormEvent, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useActionErrorMessage } from "@/hooks/use-action-error";
import { joinQueue } from "@/lib/actions/queue";
import type { OpenQueue } from "@/lib/data";
import { isUuid, storageKey } from "@/lib/queue";

export function JoinForm({
  slug,
  queues,
  smsEnabled,
}: {
  slug: string;
  queues: OpenQueue[];
  smsEnabled: boolean;
}) {
  const t = useTranslations("guest");
  const errorMessage = useActionErrorMessage();
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [partySize, setPartySize] = useState(1);
  const [guestName, setGuestName] = useState("");
  const [queueId, setQueueId] = useState(queues[0]?.id ?? "");
  const [phone, setPhone] = useState("");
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
    const result = await joinQueue(
      slug,
      guestName,
      partySize,
      queueId || undefined,
      smsEnabled && phone.trim() ? phone : undefined,
    );
    if (!result.ok) {
      setPending(false);
      setError(errorMessage(result));
      return;
    }
    window.localStorage.setItem(storageKey(slug), result.data.ticketId);
    router.push(`/q/${slug}/t/${result.data.ticketId}`);
  }

  if (!ready) {
    return <p className="mt-8 text-16 text-ink/70">{t("checkingTicket")}</p>;
  }

  if (queues.length === 0) {
    return (
      <div className="mt-8">
        <p className="text-28 font-medium">{t("lineClosedTitle")}</p>
        <p className="mt-3 text-16 leading-6 text-ink/70">{t("lineClosedBody")}</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-6">
      {queues.length > 1 ? (
        <label className="flex flex-col gap-2 text-16 font-medium">
          {t("chooseLine")}
          <Select
            name="queueId"
            required
            value={queueId}
            onChange={(event) => setQueueId(event.target.value)}
          >
            {queues.map((queue) => (
              <option key={queue.id} value={queue.id}>
                {queue.name}
              </option>
            ))}
          </Select>
        </label>
      ) : null}
      <label className="flex flex-col gap-2 text-16 font-medium">
        {t("yourName")}
        <Input
          name="guestName"
          required
          maxLength={80}
          autoComplete="name"
          value={guestName}
          onChange={(event) => setGuestName(event.target.value)}
        />
      </label>
      {smsEnabled ? (
        <label className="flex flex-col gap-2 text-16 font-medium">
          {t("smsPhone")}
          <Input
            name="phone"
            type="tel"
            autoComplete="tel"
            inputMode="tel"
            placeholder="0912345678"
            value={phone}
            onChange={(event) => setPhone(event.target.value)}
          />
          <span className="text-14 font-normal text-ink/70">{t("smsPhoneHint")}</span>
        </label>
      ) : null}
      <div className="flex items-center justify-between gap-4">
        <span className="text-16 font-medium">{t("partySize")}</span>
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="secondary"
            width="square"
            onClick={() => setPartySize((size) => Math.max(1, size - 1))}
            disabled={partySize <= 1}
            aria-label={t("fewerPeople")}
          >
            −
          </Button>
          <span className="w-8 text-center text-20 font-medium">{partySize}</span>
          <Button
            type="button"
            variant="secondary"
            width="square"
            onClick={() => setPartySize((size) => Math.min(10, size + 1))}
            disabled={partySize >= 10}
            aria-label={t("morePeople")}
          >
            +
          </Button>
        </div>
      </div>
      {error ? (
        <p className="text-16 text-alert" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? t("joining") : t("joinLine")}
      </Button>
    </form>
  );
}