import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";

import { SetupNotice, Shell } from "@/components/shell";
import { Button } from "@/components/ui/button";
import { acceptInvite, leaveWrongAccount, lookupInvite } from "@/lib/actions/invites";
import { createClient } from "@/lib/supabase/server";
import { hasPublicSupabaseEnv } from "@/lib/supabase/env";

import { InviteAccept } from "./invite-accept";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("invite");
  return { title: t("title") };
}

export default async function InvitePage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ code?: string; token_hash?: string; type?: string }>;
}) {
  if (!hasPublicSupabaseEnv()) return <SetupNotice />;

  const { token } = await params;
  const query = await searchParams;
  const invite = await lookupInvite(token);
  const t = await getTranslations("invite");
  const te = await getTranslations("errors");

  if (!invite) {
    return (
      <Shell localeToggle>
        <h1 className="text-28 font-medium">{t("notFoundTitle")}</h1>
        <p className="mt-3 text-16 leading-6 text-ink/70">{t("notFoundBody")}</p>
      </Shell>
    );
  }

  const expired = new Date(invite.expiresAt).getTime() <= Date.now();
  if (expired && !invite.acceptedAt) {
    return (
      <Shell localeToggle>
        <h1 className="text-28 font-medium">{t("expiredTitle")}</h1>
        <p className="mt-3 text-16 leading-6 text-ink/70">
          {t("expiredBody", { businessName: invite.businessName })}
        </p>
      </Shell>
    );
  }

  const supabase = await createClient();
  if (query.code) {
    await supabase.auth.exchangeCodeForSession(query.code);
  } else if (query.token_hash) {
    await supabase.auth.verifyOtp({
      token_hash: query.token_hash,
      type: query.type === "email" ? "email" : "magiclink",
    });
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const signedIn = Boolean(user && !user.is_anonymous);

  if (invite.acceptedAt) {
    if (signedIn) {
      const { data: membership } = await supabase
        .from("members")
        .select("user_id")
        .eq("user_id", user!.id)
        .limit(1);
      if (membership?.length) redirect("/host");
    }
    return (
      <Shell localeToggle>
        <h1 className="text-28 font-medium">{t("usedTitle")}</h1>
        <p className="mt-3 text-16 leading-6 text-ink/70">{t("usedBody")}</p>
      </Shell>
    );
  }

  if (signedIn && user?.email?.toLowerCase() !== invite.email) {
    return (
      <Shell localeToggle>
        <h1 className="text-28 font-medium">{t("wrongAccountTitle")}</h1>
        <p className="mt-3 text-16 leading-6 text-ink/70">
          {t("wrongAccountBody", {
            inviteEmail: invite.email,
            currentEmail: user?.email ?? "another account",
          })}
        </p>
        <form action={leaveWrongAccount.bind(null, token)} className="mt-8">
          <Button type="submit">{t("signOutAndSwitch")}</Button>
        </form>
      </Shell>
    );
  }

  if (signedIn) {
    const result = await acceptInvite(token);
    if (result && !result.ok) {
      return (
        <Shell localeToggle>
          <h1 className="text-28 font-medium">{invite.businessName}</h1>
          <p className="mt-3 text-16 text-alert" role="alert">
            {te(result.errorKey, result.errorValues)}
          </p>
        </Shell>
      );
    }
  }

  return (
    <Shell localeToggle>
      <h1 className="text-28 font-medium">{invite.businessName}</h1>
      <InviteAccept token={token} email={invite.email} businessName={invite.businessName} />
    </Shell>
  );
}