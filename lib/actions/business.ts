"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";

import type { ActionResult } from "@/lib/actions/types";
import { fail } from "@/lib/actions/result";
import { zodErrorKey } from "@/lib/actions/zod";
import { createClient } from "@/lib/supabase/server";

const nameSchema = z
  .string()
  .trim()
  .min(1, "enterName")
  .max(80, "enterName");

const businessTypeSchema = z.enum(["cafe", "restaurant", "clinic", "bank", "other"], {
  error: "chooseBusinessType",
});

const languageSchema = z.enum(["en", "am"], {
  error: "chooseLanguage",
});

const businessIdSchema = z.string().uuid("notYourPlace");
const queueIdSchema = z.string().uuid("notYourLine");

const setupSchema = z.object({
  name: nameSchema,
  type: businessTypeSchema,
  language: languageSchema,
});

function slugFromName(name: string) {
  const slug = name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");

  return slug || "place";
}

function isUniqueViolation(error: { code?: string; message?: string }) {
  return error.code === "23505" || (error.message ?? "").includes("duplicate key");
}

async function ownerContext(businessId: string) {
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

  if (error || member?.role !== "owner") return fail("ownerOnlyLines");
  return { ok: true as const, supabase, businessId: parsed.data };
}

async function queueContext(queueId: string) {
  const parsed = queueIdSchema.safeParse(queueId);
  if (!parsed.success) return fail(zodErrorKey(parsed.error, "notYourLine"));

  const supabase = await createClient();
  const { data: queue, error } = await supabase
    .from("queues")
    .select("id, business_id, sort_order")
    .eq("id", parsed.data)
    .maybeSingle();

  if (error || !queue) return fail("notYourLine");

  const owner = await ownerContext(queue.business_id);
  if (!owner.ok) return owner;
  return { ok: true as const, supabase: owner.supabase, queue };
}

function refreshDesk(slug?: string) {
  revalidatePath("/host");
  revalidatePath("/admin", "layout");
  if (slug) revalidatePath(`/q/${slug}`);
}

const avgServiceSchema = z
  .number()
  .int("enterMinutes")
  .min(1, "enterMinutes")
  .max(180, "enterMinutes");

const settingsSchema = z.object({
  name: nameSchema,
  type: businessTypeSchema,
  language: languageSchema,
  avgServiceMinutes: avgServiceSchema,
});

async function businessSlug(supabase: Awaited<ReturnType<typeof createClient>>, businessId: string) {
  const { data } = await supabase
    .from("businesses")
    .select("slug")
    .eq("id", businessId)
    .maybeSingle();
  return data?.slug;
}

export async function createBusiness(
  name: string,
  type: string,
  language: string,
): Promise<ActionResult<never> | void> {
  const parsed = setupSchema.safeParse({ name, type, language });
  if (!parsed.success) {
    return fail(zodErrorKey(parsed.error));
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) return fail("signInAgain");

  const base = slugFromName(parsed.data.name);

  for (let attempt = 0; attempt < 20; attempt += 1) {
    const slug = attempt === 0 ? base : `${base}-${attempt + 1}`;
    const { error } = await supabase.rpc("create_owned_business", {
      p_name: parsed.data.name,
      p_slug: slug,
      p_type: parsed.data.type,
      p_language: parsed.data.language,
    });

    if (!error) {
      revalidatePath("/host");
      redirect("/host");
    }

    if (error.message?.includes("already_member")) {
      return fail("alreadyHaveBusiness");
    }

    if (isUniqueViolation(error)) continue;

    console.error(error);
    return fail("createBusinessFailed");
  }

  return fail("createBusinessFailed");
}

export async function updateBusinessSettings(
  businessId: string,
  name: string,
  type: string,
  language: string,
  avgServiceMinutes: number,
): Promise<ActionResult<{ businessId: string }>> {
  const owner = await ownerContext(businessId);
  if (!owner.ok) return owner;

  const parsed = settingsSchema.safeParse({ name, type, language, avgServiceMinutes });
  if (!parsed.success) {
    return fail(zodErrorKey(parsed.error));
  }

  const { data, error } = await owner.supabase
    .from("businesses")
    .update({
      name: parsed.data.name,
      type: parsed.data.type,
      language: parsed.data.language,
      avg_service_minutes: parsed.data.avgServiceMinutes,
    })
    .eq("id", owner.businessId)
    .select("slug")
    .maybeSingle();

  if (error || !data) {
    if (error) console.error(error);
    return fail("saveSettingsFailed");
  }

  refreshDesk(data.slug);
  return { ok: true, data: { businessId: owner.businessId } };
}

export async function addQueue(
  businessId: string,
  name: string,
): Promise<ActionResult<{ queueId: string }>> {
  const owner = await ownerContext(businessId);
  if (!owner.ok) return owner;

  const parsed = nameSchema.safeParse(name);
  if (!parsed.success) return fail(zodErrorKey(parsed.error, "enterName"));

  const { data: last, error: lastError } = await owner.supabase
    .from("queues")
    .select("sort_order")
    .eq("business_id", owner.businessId)
    .order("sort_order", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (lastError) {
    console.error(lastError);
    return fail("addLineFailed");
  }

  const { data, error } = await owner.supabase
    .from("queues")
    .insert({
      business_id: owner.businessId,
      name: parsed.data,
      is_open: true,
      sort_order: (last?.sort_order ?? -1) + 1,
    })
    .select("id")
    .maybeSingle();

  if (error || !data) {
    if (error && isUniqueViolation(error)) return fail("lineExists");
    if (error) console.error(error);
    return fail("addLineFailed");
  }

  refreshDesk(await businessSlug(owner.supabase, owner.businessId));
  return { ok: true, data: { queueId: data.id } };
}

export async function renameQueue(
  queueId: string,
  name: string,
): Promise<ActionResult<{ queueId: string }>> {
  const context = await queueContext(queueId);
  if (!context.ok) return context;

  const parsed = nameSchema.safeParse(name);
  if (!parsed.success) return fail(zodErrorKey(parsed.error, "enterName"));

  const { data, error } = await context.supabase
    .from("queues")
    .update({ name: parsed.data })
    .eq("id", context.queue.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    if (error && isUniqueViolation(error)) return fail("lineExists");
    if (error) console.error(error);
    return fail("renameLineFailed");
  }

  refreshDesk(await businessSlug(context.supabase, context.queue.business_id));
  return { ok: true, data: { queueId: data.id } };
}

export async function setQueueOpen(
  queueId: string,
  isOpen: boolean,
): Promise<ActionResult<{ queueId: string }>> {
  const context = await queueContext(queueId);
  if (!context.ok) return context;

  const { data, error } = await context.supabase
    .from("queues")
    .update({ is_open: isOpen })
    .eq("id", context.queue.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    if (error) console.error(error);
    return fail("updateLineFailed");
  }

  refreshDesk(await businessSlug(context.supabase, context.queue.business_id));
  return { ok: true, data: { queueId: data.id } };
}

export async function moveQueue(
  queueId: string,
  direction: "up" | "down",
): Promise<ActionResult<{ queueId: string }>> {
  const context = await queueContext(queueId);
  if (!context.ok) return context;

  const { data: lines, error } = await context.supabase
    .from("queues")
    .select("id, sort_order")
    .eq("business_id", context.queue.business_id)
    .order("sort_order")
    .order("created_at");

  if (error || !lines) {
    if (error) console.error(error);
    return fail("reorderFailed");
  }

  const index = lines.findIndex((line) => line.id === context.queue.id);
  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (index < 0 || swapWith < 0 || swapWith >= lines.length) {
    return { ok: true, data: { queueId: context.queue.id } };
  }

  const next = [...lines];
  const [moved] = next.splice(index, 1);
  next.splice(swapWith, 0, moved);

  for (let position = 0; position < next.length; position += 1) {
    if (next[position].sort_order === position) continue;
    const { error: updateError } = await context.supabase
      .from("queues")
      .update({ sort_order: position })
      .eq("id", next[position].id);
    if (updateError) {
      console.error(updateError);
      return fail("reorderFailed");
    }
  }

  refreshDesk(await businessSlug(context.supabase, context.queue.business_id));
  return { ok: true, data: { queueId: context.queue.id } };
}

export async function deleteQueue(queueId: string): Promise<ActionResult<{ queueId: string }>> {
  const context = await queueContext(queueId);
  if (!context.ok) return context;

  const { count, error: countError } = await context.supabase
    .from("tickets")
    .select("id", { count: "exact", head: true })
    .eq("queue_id", context.queue.id)
    .eq("status", "waiting");

  if (countError) {
    console.error(countError);
    return fail("deleteLineFailed");
  }

  if ((count ?? 0) > 0) return fail("lineHasWaiting");

  const { data, error } = await context.supabase
    .from("queues")
    .delete()
    .eq("id", context.queue.id)
    .select("id")
    .maybeSingle();

  if (error || !data) {
    if (error) console.error(error);
    return fail("deleteLineFailed");
  }

  refreshDesk(await businessSlug(context.supabase, context.queue.business_id));
  return { ok: true, data: { queueId: data.id } };
}
