"use client";

import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { FormEvent, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useActionErrorMessage } from "@/hooks/use-action-error";
import { updateBusinessSettings } from "@/lib/actions/business";

const businessTypes = [
  { value: "cafe", labelKey: "typeCafe" },
  { value: "restaurant", labelKey: "typeRestaurant" },
  { value: "clinic", labelKey: "typeClinic" },
  { value: "bank", labelKey: "typeBank" },
  { value: "other", labelKey: "typeOther" },
] as const;

export function SettingsForm({
  businessId,
  name,
  type,
  language,
  avgServiceMinutes,
}: {
  businessId: string;
  name: string;
  type: string;
  language: string;
  avgServiceMinutes: number;
}) {
  const t = useTranslations("admin");
  const errorMessage = useActionErrorMessage();
  const router = useRouter();
  const [, startTransition] = useTransition();
  const [businessName, setBusinessName] = useState(name);
  const [businessType, setBusinessType] = useState(type);
  const [businessLanguage, setBusinessLanguage] = useState(language);
  const [avgMinutes, setAvgMinutes] = useState(String(avgServiceMinutes));
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    setNotice(null);
    const minutes = Number.parseInt(avgMinutes, 10);
    const result = await updateBusinessSettings(
      businessId,
      businessName,
      businessType,
      businessLanguage,
      minutes,
    );
    setPending(false);
    if (!result.ok) {
      setError(errorMessage(result));
      return;
    }
    setNotice(t("settingsSaved"));
    startTransition(() => router.refresh());
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-6">
      <label className="flex flex-col gap-2 text-16 font-medium">
        {t("businessName")}
        <Input
          name="name"
          required
          maxLength={80}
          value={businessName}
          onChange={(event) => setBusinessName(event.target.value)}
        />
      </label>
      <label className="flex flex-col gap-2 text-16 font-medium">
        {t("type")}
        <Select
          name="type"
          value={businessType}
          onChange={(event) => setBusinessType(event.target.value)}
        >
          {businessTypes.map((option) => (
            <option key={option.value} value={option.value}>
              {t(option.labelKey)}
            </option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-2 text-16 font-medium">
        {t("defaultLanguage")}
        <Select
          name="language"
          value={businessLanguage}
          onChange={(event) => setBusinessLanguage(event.target.value)}
        >
          <option value="en">{t("languageEn")}</option>
          <option value="am">{t("languageAm")}</option>
        </Select>
      </label>
      <label className="flex flex-col gap-2 text-16 font-medium">
        {t("avgServiceMinutes")}
        <Input
          name="avgServiceMinutes"
          type="number"
          min={1}
          max={180}
          required
          value={avgMinutes}
          onChange={(event) => setAvgMinutes(event.target.value)}
        />
      </label>
      {error ? (
        <p className="text-16 text-alert" role="alert">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p className="text-16" role="status">
          {notice}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? t("saving") : t("saveSettings")}
      </Button>
    </form>
  );
}