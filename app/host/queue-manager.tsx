"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { FormEvent, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useActionErrorMessage } from "@/hooks/use-action-error";
import { addQueue, deleteQueue, moveQueue, renameQueue, setQueueOpen } from "@/lib/actions/business";
import type { ActionResult } from "@/lib/actions/types";
import type { HostLine } from "@/lib/data";

export function QueueManager({
  businessId,
  lines,
  hideHeading = false,
}: {
  businessId: string;
  lines: HostLine[];
  hideHeading?: boolean;
}) {
  const t = useTranslations("lines");
  const errorMessage = useActionErrorMessage();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);

  function refresh() {
    startTransition(() => router.refresh());
  }

  async function onAdd(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending("add");
    setError(null);
    const result = await addQueue(businessId, name);
    setPending(null);
    if (!result.ok) {
      setError(errorMessage(result));
      return;
    }
    setName("");
    refresh();
  }

  async function run(key: string, action: () => Promise<ActionResult<unknown>>) {
    setPending(key);
    setError(null);
    const result = await action();
    setPending(null);
    if (!result.ok) {
      setError(errorMessage(result));
      return;
    }
    refresh();
  }

  return (
    <section className="flex flex-col gap-2">
      {hideHeading ? null : <h2 className="text-20 font-medium">{t("title")}</h2>}
      {error ? (
        <p className="text-16 text-alert" role="alert">
          {error}
        </p>
      ) : null}
      <ul>
        {lines.map((line, index) => (
          <li key={line.id} className="border-b border-line py-4">
            <form
              key={`${line.id}:${line.name}`}
              className="flex flex-wrap items-end gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                const form = new FormData(event.currentTarget);
                const nextName = String(form.get("name") ?? "");
                void run(`${line.id}:rename`, () => renameQueue(line.id, nextName));
              }}
            >
              <label className="flex min-w-48 flex-1 flex-col gap-2 text-16 font-medium">
                {t("name")}
                <Input name="name" required maxLength={80} defaultValue={line.name} />
              </label>
              <p className="pb-3 text-16 text-ink/70">{line.isOpen ? t("open") : t("closed")}</p>
              <Button type="submit" variant="secondary" width="fit" className="min-w-28" disabled={pending !== null}>
                {t("rename")}
              </Button>
              <Button
                type="button"
                variant="secondary"
                width="fit"
                className="min-w-28"
                disabled={pending !== null || index === 0}
                onClick={() => void run(`${line.id}:up`, () => moveQueue(line.id, "up"))}
              >
                {t("moveUp")}
              </Button>
              <Button
                type="button"
                variant="secondary"
                width="fit"
                className="min-w-28"
                disabled={pending !== null || index === lines.length - 1}
                onClick={() => void run(`${line.id}:down`, () => moveQueue(line.id, "down"))}
              >
                {t("moveDown")}
              </Button>
              <Button
                type="button"
                variant="secondary"
                width="fit"
                className="min-w-28"
                disabled={pending !== null}
                onClick={() => void run(`${line.id}:open`, () => setQueueOpen(line.id, !line.isOpen))}
              >
                {line.isOpen ? t("close") : t("openAction")}
              </Button>
              <Button
                type="button"
                variant="danger"
                width="fit"
                className="min-w-28"
                disabled={pending !== null || line.waiting > 0}
                onClick={() => void run(`${line.id}:delete`, () => deleteQueue(line.id))}
              >
                {t("delete")}
              </Button>
            </form>
            {line.waiting > 0 ? (
              <p className="mt-2 text-14 text-ink/70">{t("peopleWaiting")}</p>
            ) : null}
          </li>
        ))}
      </ul>
      <form onSubmit={onAdd} className="mt-4 flex flex-wrap items-end gap-3">
        <label className="flex min-w-48 flex-1 flex-col gap-2 text-16 font-medium">
          {t("newLine")}
          <Input
            name="name"
            required
            maxLength={80}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <Button type="submit" width="fit" className="min-w-28" disabled={pending !== null}>
          {pending === "add" ? t("adding") : t("addLine")}
        </Button>
      </form>
    </section>
  );
}