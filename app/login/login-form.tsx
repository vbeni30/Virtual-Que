"use client";

import { useTranslations } from "next-intl";
import { FormEvent, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useActionErrorMessage } from "@/hooks/use-action-error";
import { sendMagicLink } from "@/lib/actions/auth";

export function LoginForm({ localInbox }: { localInbox: boolean }) {
  const t = useTranslations("auth");
  const errorMessage = useActionErrorMessage();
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
      setError(errorMessage(result));
      return;
    }
    setSent(true);
  }

  if (sent) {
    return (
      <div className="mt-8">
        <p className="text-28 font-medium">{t("checkEmailTitle")}</p>
        <p className="mt-3 text-16 leading-6 text-ink/70">{t("checkEmailBody", { email })}</p>
        {localInbox ? (
          <p className="mt-3 text-16 leading-6 text-ink/70">{t("mailpit")}</p>
        ) : null}
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-5">
      <label className="flex flex-col gap-2 text-16 font-medium">
        {t("email")}
        <Input
          name="email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      {error ? (
        <p className="text-16 text-alert" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? t("sending") : t("sendLink")}
      </Button>
    </form>
  );
}