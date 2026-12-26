"use server";

import { z } from "zod";

import { fail } from "@/lib/actions/result";
import type { ActionResult } from "@/lib/actions/types";
import { zodErrorKey } from "@/lib/actions/zod";
import { createClient } from "@/lib/supabase/server";

const ticketIdSchema = z
  .string()
  .regex(
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i,
    "ticketNotFound",
  );

const pushSubscriptionSchema = z.object({
  endpoint: z.string().min(1),
  expirationTime: z.number().nullable().optional(),
  keys: z.object({
    p256dh: z.string().min(1),
    auth: z.string().min(1),
  }),
});

export async function savePushSubscription(
  ticketId: string,
  subscription: unknown,
): Promise<ActionResult<null>> {
  const idParsed = ticketIdSchema.safeParse(ticketId);
  if (!idParsed.success) return fail(zodErrorKey(idParsed.error, "ticketNotFound"));

  const subParsed = pushSubscriptionSchema.safeParse(subscription);
  if (!subParsed.success) return fail("checkAgain");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return fail("ticketNotFound");

  const { error } = await supabase.from("notify_channels").upsert(
    {
      ticket_id: idParsed.data,
      kind: "push",
      endpoint: subParsed.data,
    },
    { onConflict: "ticket_id,kind" },
  );

  if (error) {
    console.error(error);
    return fail("generic");
  }

  return { ok: true, data: null };
}