import "server-only";

import { createClient } from "@/lib/supabase/server";
import type { HostInvite, HostLine, HostPerson } from "@/lib/data";
import { loadInvites, loadStaff, loadQueueLines } from "@/lib/data";

export type OwnerBusinessOption = {
  id: string;
  name: string;
};

export type AdminPlace = {
  businessId: string;
  currentUserId: string;
  name: string;
  slug: string;
  type: string;
  language: string;
  avgServiceMinutes: number;
  lines: HostLine[];
  people: HostPerson[];
  invites: HostInvite[];
};

export async function getOwnerBusinessOptions(): Promise<OwnerBusinessOption[] | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) return null;

  const { data: memberships, error } = await supabase
    .from("members")
    .select("business_id")
    .eq("user_id", user.id)
    .eq("role", "owner");

  if (error) throw new Error(error.message);
  if (!memberships?.length) return [];

  const ids = memberships.map((row) => row.business_id);
  const { data: businesses, error: businessError } = await supabase
    .from("businesses")
    .select("id, name")
    .in("id", ids)
    .order("name");

  if (businessError) throw new Error(businessError.message);
  return (businesses ?? []).map((business) => ({ id: business.id, name: business.name }));
}

export function pickOwnerBusinessId(
  options: OwnerBusinessOption[],
  place?: string,
) {
  if (place && options.some((option) => option.id === place)) return place;
  return options[0]?.id ?? null;
}

export async function getAdminPlace(businessId: string): Promise<AdminPlace | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user || user.is_anonymous) return null;

  const { data: member, error: memberError } = await supabase
    .from("members")
    .select("role")
    .eq("business_id", businessId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (memberError || member?.role !== "owner") return null;

  const { data: business, error } = await supabase
    .from("businesses")
    .select("id, name, slug, type, language, avg_service_minutes")
    .eq("id", businessId)
    .maybeSingle();

  if (error) throw new Error(error.message);
  if (!business) return null;

  const lines = await loadQueueLines(business.id);
  const people = await loadStaff(business.id);
  const invites = await loadInvites(business.id);

  return {
    businessId: business.id,
    currentUserId: user.id,
    name: business.name,
    slug: business.slug,
    type: business.type,
    language: business.language,
    avgServiceMinutes: business.avg_service_minutes,
    lines,
    people,
    invites,
  };
}