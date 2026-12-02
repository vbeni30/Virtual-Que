"use client";

import Link from "next/link";
import { useEffect } from "react";

import { storageKey } from "@/lib/queue";

export function ClearSavedTicket({ slug }: { slug: string }) {
  useEffect(() => {
    window.localStorage.removeItem(storageKey(slug));
  }, [slug]);

  return (
    <Link
      href={`/q/${slug}`}
      className="mt-8 inline-flex h-14 items-center justify-center rounded-full bg-ink px-5 text-base font-medium text-paper"
    >
      Join the line
    </Link>
  );
}
