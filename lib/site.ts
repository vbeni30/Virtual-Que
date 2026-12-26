import "server-only";

import { headers } from "next/headers";

export async function publicSiteOrigin() {
  const headerStore = await headers();
  const host = headerStore.get("x-forwarded-host") ?? headerStore.get("host");
  if (!host) return null;

  const forwarded = headerStore.get("x-forwarded-proto");
  const local = host.includes("localhost") || host.includes("127.0.0.1");
  const proto = forwarded ?? (local ? "http" : "https");
  return `${proto}://${host}`;
}