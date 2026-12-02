import type { Metadata } from "next";
import { redirect } from "next/navigation";

import { SetupNotice, Shell } from "@/components/shell";
import { signOut } from "@/lib/actions/auth";
import { getHostDesks } from "@/lib/data";
import { hasPublicSupabaseEnv } from "@/lib/supabase/env";

import { QueueBoard } from "./queue-board";

export const metadata: Metadata = {
  title: "Desk",
};

export default async function HostPage() {
  if (!hasPublicSupabaseEnv()) return <SetupNotice />;

  const desks = await getHostDesks();
  if (!desks) redirect("/login");

  return (
    <Shell
      wide
      action={
        <form action={signOut}>
          <button type="submit" className="underline-offset-4 hover:underline">
            Sign out
          </button>
        </form>
      }
    >
      <QueueBoard desks={desks} />
    </Shell>
  );
}
