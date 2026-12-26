import { redirect } from "next/navigation";

import { getOwnerBusinessOptions } from "@/lib/admin";

export default async function AdminIndexPage() {
  const options = await getOwnerBusinessOptions();
  if (!options?.length) redirect("/host");
  redirect(`/admin/queues?place=${options[0].id}`);
}