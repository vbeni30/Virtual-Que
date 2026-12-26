"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";

import { fail } from "@/lib/actions/result";
import type { ActionResult } from "@/lib/actions/types";
import { zodErrorKey } from "@/lib/actions/zod";
import { createClient } from "@/lib/supabase/server";

const emailSchema = z
  .string()
  .trim()
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "validEmail")
  .max(200, "validEmail");

export async function sendMagicLink(email: string): Promise<ActionResult<null>> {
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) {
    return fail(zodErrorKey(parsed.error, "validEmail"));
  }

  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  const proto = headerStore.get("x-forwarded-proto") ?? "http";
  if (!host) return fail("sendSignInLink");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user?.is_anonymous) {
    await supabase.auth.signOut();
  }

  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data,
    options: {
      emailRedirectTo: `${proto}://${host}/auth/callback`,
    },
  });

  if (error) {
    console.error(error);
    return fail("sendSignInLink");
  }

  return { ok: true, data: null };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}