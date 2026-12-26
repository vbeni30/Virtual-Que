"use server";

import { randomBytes } from "node:crypto";

import { createClient as createAuthClient } from "@supabase/supabase-js";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { ActionResult } from "@/lib/actions/types";
import { fail } from "@/lib/actions/result";
import { zodErrorKey } from "@/lib/actions/zod";
import { createClient } from "@/lib/supabase/server";

const emailSchema = z
  .string()
  .trim()
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "validEmail")
  .max(200, "validEmail");

const tokenSchema = z.string().regex(/^[A-Za-z0-9_-]{32,128}$/, "inviteInvalid");

const businessIdSchema = z.string().uuid("notYourPlace");
const memberIdSchema = z.string().uuid("personNotOnDesk");
const inviteIdSchema = z.string().uuid("inviteNotOnDesk");

export type InviteDetails = {
  email: string;
  role: string;
  businessName: string;
  expiresAt: string;
  acceptedAt: string | null;
};

function isToken(token: string) {
  return tokenSchema.safeParse(token).success;
}

async function appOrigin() {
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  const proto = headerStore.get("x-forwarded-proto") ?? "http";
  if (!host) return null;
  return `${proto}://${host}`;
}

/** Implicit flow so the link works in the invitee's browser, not only the owner's. */
async function sendMagicLinkTo(email: string, nextPath: string): Promise<ActionResult<null>> {
  const origin = await appOrigin();
  if (!origin) return fail("sendInviteFailed");

  const auth = createAuthClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
        flowType: "implicit",
      },
    },
  );

  const { error } = await auth.auth.signInWithOtp({
    email,
    options: {
      emailRedirectTo: `${origin}${nextPath}`,
      shouldCreateUser: true,
    },
  });

  if (error) {
    console.error(error);
    return fail("sendInviteFailed");
  }

  return { ok: true, data: null };
}

async function ownerClient(businessId: string) {
  const parsed = businessIdSchema.safeParse(businessId);
  if (!parsed.success) return fail(zodErrorKey(parsed.error, "notYourPlace"));

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) return fail("signInAgain");

  const { data: member, error } = await supabase
    .from("members")
    .select("role")
    .eq("business_id", parsed.data)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || member?.role !== "owner") return fail("ownerOnlyStaff");
  return { ok: true as const, supabase, businessId: parsed.data, userId: user.id };
}

export async function lookupInvite(token: string): Promise<InviteDetails | null> {
  if (!isToken(token)) return null;

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("lookup_invite", { p_token: token });
  if (error) {
    console.error(error);
    return null;
  }

  const invite = data?.[0];
  if (!invite) return null;

  return {
    email: invite.email,
    role: invite.role,
    businessName: invite.business_name,
    expiresAt: invite.expires_at,
    acceptedAt: invite.accepted_at,
  };
}

export async function inviteHost(
  businessId: string,
  email: string,
): Promise<ActionResult<{ email: string }>> {
  const owner = await ownerClient(businessId);
  if (!owner.ok) return owner;

  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return fail(zodErrorKey(parsed.error, "validEmail"));
  const address = parsed.data.toLowerCase();

  const { data: staff, error: staffError } = await owner.supabase.rpc("list_business_staff", {
    p_business_id: owner.businessId,
  });
  if (staffError) {
    console.error(staffError);
    return fail("sendInviteFailed");
  }

  const already = (staff ?? []).some((person) => person.email?.toLowerCase() === address);
  if (already) return fail("alreadyOnDesk");

  const { error: clearError } = await owner.supabase
    .from("invites")
    .delete()
    .eq("business_id", owner.businessId)
    .eq("email", address)
    .is("accepted_at", null);

  if (clearError) {
    console.error(clearError);
    return fail("sendInviteFailed");
  }

  const token = randomBytes(32).toString("base64url");
  const { error: insertError } = await owner.supabase.from("invites").insert({
    business_id: owner.businessId,
    email: address,
    role: "host",
    token,
  });

  if (insertError) {
    console.error(insertError);
    return fail("sendInviteFailed");
  }

  const sent = await sendMagicLinkTo(address, `/invite/${token}`);
  if (!sent.ok) {
    await owner.supabase.from("invites").delete().eq("token", token);
    return sent;
  }

  revalidatePath("/host");
  revalidatePath("/admin", "layout");
  return { ok: true, data: { email: address } };
}

export async function sendInviteLink(token: string): Promise<ActionResult<{ email: string }>> {
  const invite = await lookupInvite(token);
  if (!invite) return fail("inviteInvalid");
  if (invite.acceptedAt) return fail("inviteUsed");
  if (new Date(invite.expiresAt).getTime() <= Date.now()) {
    return fail("inviteExpired");
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (user?.is_anonymous || (user && user.email?.toLowerCase() !== invite.email)) {
    await supabase.auth.signOut();
  }

  const sent = await sendMagicLinkTo(invite.email, `/invite/${token}`);
  if (!sent.ok) return sent;
  return { ok: true, data: { email: invite.email } };
}

function inviteMismatch(inviteEmail: string, currentEmail: string | undefined) {
  return fail("inviteWrongAccount", {
    inviteEmail,
    currentEmail: currentEmail ?? "another account",
  });
}

export async function acceptInvite(token: string) {
  if (!isToken(token)) return fail("inviteInvalid");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) return fail("inviteSignInEmail");

  const invite = await lookupInvite(token);
  if (!invite) return fail("inviteInvalid");
  if (new Date(invite.expiresAt).getTime() <= Date.now() && !invite.acceptedAt) {
    return fail("inviteExpired");
  }
  if (user.email?.toLowerCase() !== invite.email) {
    return inviteMismatch(invite.email, user.email);
  }

  const { error } = await supabase.rpc("accept_invite", { p_token: token });
  if (error) {
    if (error.message.includes("already_accepted") || invite.acceptedAt) {
      const { data: membership } = await supabase
        .from("members")
        .select("user_id")
        .eq("user_id", user.id)
        .limit(1);
      if (membership?.length) redirect("/host");
      return fail("inviteUsed");
    }
    if (error.message.includes("expired")) {
      return fail("inviteExpired");
    }
    if (error.message.includes("email_mismatch")) {
      return inviteMismatch(invite.email, user.email);
    }
    console.error(error);
    return fail("acceptInviteFailed");
  }

  revalidatePath("/host");
  revalidatePath("/admin", "layout");
  redirect("/host");
}

export async function leaveWrongAccount(token: string) {
  if (!isToken(token)) redirect("/login");
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect(`/invite/${token}`);
}

export async function revokeInvite(
  businessId: string,
  inviteId: string,
): Promise<ActionResult<{ inviteId: string }>> {
  const owner = await ownerClient(businessId);
  if (!owner.ok) return owner;

  const parsed = inviteIdSchema.safeParse(inviteId);
  if (!parsed.success) return fail(zodErrorKey(parsed.error, "inviteNotOnDesk"));

  const { error } = await owner.supabase
    .from("invites")
    .delete()
    .eq("id", parsed.data)
    .eq("business_id", owner.businessId);

  if (error) {
    console.error(error);
    return fail("cancelInviteFailed");
  }

  revalidatePath("/host");
  revalidatePath("/admin", "layout");
  return { ok: true, data: { inviteId: parsed.data } };
}

export async function removeMember(
  businessId: string,
  userId: string,
): Promise<ActionResult<{ userId: string }>> {
  const owner = await ownerClient(businessId);
  if (!owner.ok) return owner;

  const parsed = memberIdSchema.safeParse(userId);
  if (!parsed.success) return fail(zodErrorKey(parsed.error, "personNotOnDesk"));

  const { data: staff, error: staffError } = await owner.supabase.rpc("list_business_staff", {
    p_business_id: owner.businessId,
  });
  if (staffError) {
    console.error(staffError);
    return fail("removePersonFailed");
  }

  const person = (staff ?? []).find((member) => member.user_id === parsed.data);
  if (!person) return fail("personNotOnDesk");

  const owners = (staff ?? []).filter((member) => member.role === "owner");
  if (person.role === "owner" && owners.length <= 1) {
    return fail("onlyOwner");
  }

  const { error, count } = await owner.supabase
    .from("members")
    .delete({ count: "exact" })
    .eq("business_id", owner.businessId)
    .eq("user_id", parsed.data);

  if (error || !count) {
    if (error) console.error(error);
    return fail(person.role === "owner" ? "onlyOwner" : "removePersonFailed");
  }

  revalidatePath("/host");
  revalidatePath("/admin", "layout");
  return { ok: true, data: { userId: parsed.data } };
}