import Link from "next/link";
import { getTranslations } from "next-intl/server";

import { Shell } from "@/components/shell";
import { buttonClasses } from "@/components/ui/button";

export default async function Home() {
  const t = await getTranslations("home");

  return (
    <Shell localeToggle>
      <h1 className="text-48 font-medium">{t("headline")}</h1>
      <p className="mt-4 text-16 leading-6 text-ink/70">{t("lead")}</p>
      <div className="mt-8 flex flex-col gap-3">
        <Link href="/q/buna-house" className={buttonClasses("primary")}>
          {t("joinDemo")}
        </Link>
        <Link href="/login" className={buttonClasses("secondary")}>
          {t("staffDesk")}
        </Link>
      </div>
    </Shell>
  );
}