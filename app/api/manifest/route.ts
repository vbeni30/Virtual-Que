import { NextResponse } from "next/server";

import { pwaTheme } from "@/lib/design-tokens";
import { isSecretToken } from "@/lib/queue";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const token = searchParams.get("t");
  if (!token || !isSecretToken(token)) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const admin = createAdminClient();
  const { data: ticket, error } = await admin
    .from("tickets")
    .select("id, queue_id")
    .eq("secret_token", token)
    .maybeSingle();

  if (error || !ticket) {
    return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  const { data: queue } = await admin
    .from("queues")
    .select("business_id")
    .eq("id", ticket.queue_id)
    .maybeSingle();

  const { data: business } = queue
    ? await admin.from("businesses").select("name").eq("id", queue.business_id).maybeSingle()
    : { data: null };

  const origin = new URL(request.url).origin;
  const name = business?.name ?? "Virtual Queue";
  const startUrl = `/r/${token}`;

  const manifest = {
    name,
    short_name: name.length > 12 ? `${name.slice(0, 12)}…` : name,
    description: name,
    start_url: startUrl,
    scope: "/",
    display: "standalone",
    background_color: pwaTheme.backgroundColor,
    theme_color: pwaTheme.themeColor,
    icons: [
      {
        src: `${origin}/api/manifest/icon?size=192`,
        sizes: "192x192",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: `${origin}/api/manifest/icon?size=512`,
        sizes: "512x512",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };

  return NextResponse.json(manifest, {
    headers: {
      "Content-Type": "application/manifest+json",
      "Cache-Control": "private, max-age=60",
    },
  });
}