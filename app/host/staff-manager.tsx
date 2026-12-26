"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { FormEvent, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useActionErrorMessage } from "@/hooks/use-action-error";
import { inviteHost, removeMember, revokeInvite } from "@/lib/actions/invites";
import type { ActionResult } from "@/lib/actions/types";
import type { HostInvite, HostPerson } from "@/lib/data";

export function StaffManager({
  businessId,
  currentUserId,
  people,
  invites,
  hideHeading = false,
}: {
  businessId: string;
  currentUserId: string;
  people: HostPerson[];
  invites: HostInvite[];
  hideHeading?: boolean;
}) {
  const t = useTranslations("staff");
  const errorMessage = useActionErrorMessage();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const ownerCount = people.filter((person) => person.role === "owner").length;

  function refresh() {
    startTransition(() => router.refresh());
  }

  async function onInvite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending("invite");
    setError(null);
    setNotice(null);
    const result = await inviteHost(businessId, email);
    setPending(null);
    if (!result.ok) {
      setError(errorMessage(result));
      return;
    }
    setEmail("");
    setNotice(t("inviteSent", { email: result.data.email }));
    refresh();
  }

  async function run(key: string, action: () => Promise<ActionResult<unknown>>) {
    setPending(key);
    setError(null);
    setNotice(null);
    const result = await action();
    setPending(null);
    if (!result.ok) {
      setError(errorMessage(result));
      return;
    }
    refresh();
  }

  const staff = [...people].sort((a, b) => {
    if (a.role !== b.role) return a.role === "owner" ? -1 : 1;
    return a.email.localeCompare(b.email);
  });

  return (
    <section className="flex flex-col gap-2">
      {hideHeading ? null : <h2 className="text-20 font-medium">{t("title")}</h2>}
      {error ? (
        <p className="text-16 text-alert" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="text-16" role="status">
          {notice}
        </p>
      ) : null}
      <form onSubmit={onInvite} className="flex flex-wrap items-end gap-3">
        <label className="flex min-w-48 flex-1 flex-col gap-2 text-16 font-medium">
          {t("email")}
          <Input
            name="email"
            type="email"
            required
            maxLength={200}
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <Button type="submit" width="fit" className="min-w-28" disabled={pending !== null}>
          {pending === "invite" ? t("sending") : t("sendInvite")}
        </Button>
      </form>
      <h3 className="mt-4 text-16 font-medium">{t("pendingInvites")}</h3>
      {invites.length === 0 ? (
        <p className="border-b border-line py-4 text-16 text-ink/70">{t("noInvites")}</p>
      ) : (
        <ul>
          {invites.map((invite) => (
            <li key={invite.id} className="flex flex-wrap items-center gap-3 border-b border-line py-4">
              <p className="min-w-48 flex-1 text-16">{invite.email}</p>
              <p className="text-16 text-ink/70">{invite.expired ? t("expired") : t("waiting")}</p>
              <Button
                type="button"
                variant="danger"
                width="fit"
                className="min-w-28"
                disabled={pending !== null}
                onClick={() => void run(invite.id, () => revokeInvite(businessId, invite.id))}
              >
                {t("cancel")}
              </Button>
            </li>
          ))}
        </ul>
      )}
      <h3 className="mt-4 text-16 font-medium">{t("onDesk")}</h3>
      <ul>
        {staff.map((person) => {
          const lastOwner = person.role === "owner" && ownerCount <= 1;
          return (
            <li key={person.userId} className="flex flex-wrap items-center gap-3 border-b border-line py-4">
              <p className="min-w-48 flex-1 text-16">
                {person.email}
                {person.userId === currentUserId ? ` ${t("you")}` : ""}
              </p>
              <p className="text-16 text-ink/70">{person.role === "owner" ? t("owner") : t("host")}</p>
              {lastOwner ? (
                <p className="text-16 text-ink/70">{t("onlyOwner")}</p>
              ) : (
                <Button
                  type="button"
                  variant="danger"
                  width="fit"
                  className="min-w-28"
                  disabled={pending !== null}
                  onClick={() => void run(person.userId, () => removeMember(businessId, person.userId))}
                >
                  {t("remove")}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}