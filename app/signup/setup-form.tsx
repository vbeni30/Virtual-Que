"use client";

import { useTranslations } from "next-intl";
import { FormEvent, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select } from "@/components/ui/select";
import { useActionErrorMessage } from "@/hooks/use-action-error";
import { createBusiness } from "@/lib/actions/business";

const businessTypes = [
  { value: "cafe", labelKey: "typeCafe" },
  { value: "restaurant", labelKey: "typeRestaurant" },
  { value: "clinic", labelKey: "typeClinic" },
  { value: "bank", labelKey: "typeBank" },
  { value: "other", labelKey: "typeOther" },
] as const;

export function SetupForm() {
  const t = useTranslations("signup");
  const tAdmin = useTranslations("admin");
  const errorMessage = useActionErrorMessage();
  const [name, setName] = useState("");
  const [type, setType] = useState<(typeof businessTypes)[number]["value"]>("cafe");
  const [language, setLanguage] = useState<"en" | "am">("en");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await createBusiness(name, type, language);
    if (result && !result.ok) {
      setPending(false);
      setError(errorMessage(result));
    }
  }

  return (
    <form onSubmit={onSubmit} className="mt-8 flex flex-col gap-6">
      <label className="flex flex-col gap-2 text-16 font-medium">
        {t("name")}
        <Input
          name="name"
          required
          maxLength={80}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </label>
      <label className="flex flex-col gap-2 text-16 font-medium">
        {t("type")}
        <Select name="type" value={type} onChange={(event) => setType(event.target.value as typeof type)}>
          {businessTypes.map((option) => (
            <option key={option.value} value={option.value}>
              {tAdmin(option.labelKey)}
            </option>
          ))}
        </Select>
      </label>
      <label className="flex flex-col gap-2 text-16 font-medium">
        {t("defaultLanguage")}
        <Select
          name="language"
          value={language}
          onChange={(event) => setLanguage(event.target.value as typeof language)}
        >
          <option value="en">{tAdmin("languageEn")}</option>
          <option value="am">{tAdmin("languageAm")}</option>
        </Select>
      </label>
      {error ? (
        <p className="text-16 text-alert" role="alert">
          {error}
        </p>
      ) : null}
      <Button type="submit" disabled={pending}>
        {pending ? t("creating") : t("create")}
      </Button>
    </form>
  );
}