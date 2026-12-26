"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { usePathname, useSearchParams } from "next/navigation";

import { buttonClasses } from "@/components/ui/button";
import type { OwnerBusinessOption } from "@/lib/admin";

export function AdminChrome({ businesses }: { businesses: OwnerBusinessOption[] }) {
  const t = useTranslations("admin");
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const placeParam = searchParams.get("place");
  const placeId =
    placeParam && businesses.some((business) => business.id === placeParam)
      ? placeParam
      : (businesses[0]?.id ?? "");
  const query = new URLSearchParams(searchParams.toString());
  query.set("place", placeId);
  const suffix = `?${query.toString()}`;

  const tabs = [
    { href: "/admin/queues", label: t("queues") },
    { href: "/admin/staff", label: t("staff") },
    { href: "/admin/qr", label: t("qr") },
    { href: "/admin/settings", label: t("settings") },
  ] as const;

  return (
    <div className="admin-chrome flex flex-col gap-6 print:hidden">
      <Link href="/host" className={`${buttonClasses("secondary", "fit")} min-h-[44px] w-full sm:w-auto`}>
        {t("openHost")}
      </Link>
      {businesses.length > 1 ? (
        <label className="flex flex-col gap-2 text-16 font-medium">
          {t("place")}
          <select
            className="h-[52px] w-full rounded-control border border-line bg-paper px-3 text-16 text-ink"
            value={placeId}
            onChange={(event) => {
              const url = new URL(window.location.href);
              url.searchParams.set("place", event.target.value);
              window.location.href = url.toString();
            }}
          >
            {businesses.map((business) => (
              <option key={business.id} value={business.id}>
                {business.name}
              </option>
            ))}
          </select>
        </label>
      ) : null}
      <nav className="flex flex-wrap gap-2 border-b border-line pb-4" aria-label={t("title")}>
        {tabs.map((tab) => {
          const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
          return (
            <Link
              key={tab.href}
              href={`${tab.href}${suffix}`}
              className={
                active
                  ? buttonClasses("primary", "fit")
                  : `${buttonClasses("secondary", "fit")} min-h-[44px]`
              }
              aria-current={active ? "page" : undefined}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}