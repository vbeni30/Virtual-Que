import type { ReactNode } from "react";
import { getTranslations } from "next-intl/server";

import { LocaleToggle } from "@/components/locale-toggle";

export async function Shell({
  children,
  action,
  desk = false,
  admin = false,
  localeToggle = false,
}: {
  children: ReactNode;
  action?: ReactNode;
  desk?: boolean;
  admin?: boolean;
  localeToggle?: boolean;
}) {
  const t = await getTranslations("app");
  const width = desk ? "max-w-6xl" : admin ? "max-w-admin" : "max-w-guest";

  return (
    <div
      className={`mx-auto flex min-h-screen w-full flex-col px-5 py-8 text-left ${width}`}
    >
      <header
        className={`mb-8 flex items-center justify-between gap-4 text-14 text-ink/70 ${admin ? "print:hidden" : ""}`}
      >
        <span>{t("name")}</span>
        <div className="flex items-center gap-3">
          {localeToggle ? <LocaleToggle /> : null}
          {action}
        </div>
      </header>
      <div className="flex flex-1 flex-col">{children}</div>
    </div>
  );
}

export async function SetupNotice() {
  const t = await getTranslations("setup");
  return (
    <Shell>
      <h1 className="text-28 font-medium">{t("title")}</h1>
      <p className="mt-3 text-16 leading-6 text-ink/70">{t("body")}</p>
    </Shell>
  );
}