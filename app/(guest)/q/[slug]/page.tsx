import type { Metadata } from "next";

import { SetupNotice, Shell } from "@/components/shell";
import { getPlace } from "@/lib/data";
import { hasPublicSupabaseEnv } from "@/lib/supabase/env";

import { JoinForm } from "./join-form";

export const metadata: Metadata = {
  title: "Join the line",
};

export default async function GuestQueuePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  if (!hasPublicSupabaseEnv()) return <SetupNotice />;

  const { slug } = await params;
  const place = await getPlace(slug);

  if (!place) {
    return (
      <Shell>
        <h1 className="text-4xl font-semibold tracking-tight">Queue not found</h1>
        <p className="mt-3 text-lg leading-7 text-muted">
          This link does not match a place that is taking numbers.
        </p>
      </Shell>
    );
  }

  return (
    <Shell>
      <h1 className="text-4xl font-semibold tracking-tight">{place.businessName}</h1>
      <JoinForm slug={place.slug} isOpen={place.isOpen} />
    </Shell>
  );
}
