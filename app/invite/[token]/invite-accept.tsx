"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { useActionErrorMessage } from "@/hooks/use-action-error";
import { acceptInvite, sendInviteLink } from "@/lib/actions/invites";
import { createClient } from "@/lib/supabase/client";

export function InviteAccept({
  token,
  email,
  businessName,
}: {
  token: string;
  email: string;
  businessName: string;
}) {
  const t = useTranslations("invite");
  const errorMessage = useActionErrorMessage();
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(true);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const supabase = createClient();
      const hash = new URLSearchParams(window.location.hash.replace(/^#/, ""));
      const accessToken = hash.get("access_token");
      const refreshToken = hash.get("refresh_token");
      if (accessToken && refreshToken) {
        await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
        window.history.replaceState(null, "", window.location.pathname);
      }

      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (cancelled) return;
      if (!user || user.is_anonymous) {
        setPending(false);
        return;
      }

      const result = await acceptInvite(token);
      if (cancelled) return;
      if (result && !result.ok) {
        setPending(false);
        setError(errorMessage(result));
        return;
      }
      router.push("/host");
    })();

    return () => {
      cancelled = true;
    };
  }, [router, token]);

  async function resend() {
    setPending(true);
    setError(null);
    setNotice(null);
    const result = await sendInviteLink(token);
    setPending(false);
    if (!result.ok) {
      setError(errorMessage(result));
      return;
    }
    setNotice(t("linkSent", { email: result.data.email }));
  }

  return (
    <div className="mt-8 flex flex-col gap-6">
      <p className="text-16 leading-6 text-ink/70">{t("invitedLead", { businessName, email })}</p>
      {pending ? <p className="text-16 text-ink/70">{t("checking")}</p> : null}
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
      {pending ? null : (
        <Button type="button" onClick={() => void resend()}>
          {t("emailLink")}
        </Button>
      )}
    </div>
  );
}