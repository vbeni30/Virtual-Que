import "server-only";

import { redirect } from "next/navigation";

import {
  getAdminPlace,
  getOwnerBusinessOptions,
  pickOwnerBusinessId,
} from "@/lib/admin";

export async function loadAdminPage(place?: string) {
  const options = await getOwnerBusinessOptions();
  if (!options) redirect("/login");
  if (!options.length) redirect("/host");

  const businessId = pickOwnerBusinessId(options, place);
  if (!businessId) redirect("/host");

  const admin = await getAdminPlace(businessId);
  if (!admin) redirect("/host");

  return { options, placeId: businessId, admin };
}

export function adminQuery(placeId: string) {
  return `?place=${placeId}`;
}