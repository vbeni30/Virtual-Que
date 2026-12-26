"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect } from "react";

import { buttonClasses } from "@/components/ui/button";
import { storageKey } from "@/lib/queue";

export function ClearSavedTicket({ slug }: { slug: string }) {
  const t = useTranslations("guest");

  useEffect(() => {
    window.localStorage.removeItem(storageKey(slug));
  }, [slug]);

  return (
    <Link href={`/q/${slug}`} className={`mt-8 ${buttonClasses()}`}>
      {t("joinLine")}
    </Link>
  );
}