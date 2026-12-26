"use client";

import QRCode from "qrcode";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";

export function QrSign({
  businessName,
  joinUrl,
  slug,
}: {
  businessName: string;
  joinUrl: string;
  slug: string;
}) {
  const t = useTranslations("admin");
  const signRef = useRef<HTMLDivElement>(null);
  const [qrSrc, setQrSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(joinUrl, {
      errorCorrectionLevel: "M",
      margin: 1,
      width: 480,
      color: { dark: "#000000", light: "#ffffff" },
    }).then((url) => {
      if (!cancelled) setQrSrc(url);
    });
    return () => {
      cancelled = true;
    };
  }, [joinUrl]);

  function printSign() {
    window.print();
  }

  async function downloadPng() {
    if (!qrSrc) return;
    const width = 1240;
    const height = 1754;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.fillStyle = "#000000";
    ctx.textAlign = "center";

    ctx.font = "bold 64px Figtree, sans-serif";
    ctx.fillText(businessName, width / 2, 140);

    const qrImage = new Image();
    await new Promise<void>((resolve, reject) => {
      qrImage.onload = () => resolve();
      qrImage.onerror = () => reject(new Error("qr"));
      qrImage.src = qrSrc;
    });

    const qrSize = 720;
    const qrX = (width - qrSize) / 2;
    ctx.drawImage(qrImage, qrX, 220, qrSize, qrSize);

    ctx.font = "40px Figtree, sans-serif";
    ctx.fillText(t("qrScanEn"), width / 2, 1020);
    ctx.font = "40px 'Noto Sans Ethiopic', sans-serif";
    ctx.fillText(t("qrScanAm"), width / 2, 1090);

    ctx.font = "32px Figtree, sans-serif";
    ctx.fillText(t("qrNoAppEn"), width / 2, 1180);
    ctx.font = "32px 'Noto Sans Ethiopic', sans-serif";
    ctx.fillText(t("qrNoAppAm"), width / 2, 1240);

    const link = document.createElement("a");
    link.download = `${slug}-sign.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  }

  return (
    <div className="mt-8 flex flex-col gap-6 print:mt-0">
      <div className="admin-chrome flex flex-wrap gap-3 print:hidden">
        <Button type="button" width="fit" className="min-h-[44px] min-w-28" onClick={printSign}>
          {t("print")}
        </Button>
        <Button
          type="button"
          variant="secondary"
          width="fit"
          className="min-h-[44px] min-w-28"
          onClick={() => void downloadPng()}
          disabled={!qrSrc}
        >
          {t("downloadPng")}
        </Button>
      </div>
      <p className="text-14 text-ink/70 print:hidden">{joinUrl}</p>
      <div
        ref={signRef}
        className="qr-sign-print mx-auto flex w-full max-w-[148mm] flex-col items-center gap-6 border border-line bg-white p-8 text-center text-black print:border-0 print:p-0"
      >
        <h2 className="text-28 font-medium text-black">{businessName}</h2>
        {qrSrc ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={qrSrc}
            alt={t("qrAlt")}
            className="h-auto w-full max-w-[8cm] min-w-[8cm] print:max-w-[8cm] print:min-w-[8cm]"
          />
        ) : (
          <p className="text-16 text-black/70">{t("makingQr")}</p>
        )}
        <div className="flex flex-col gap-2 text-16 leading-6 text-black">
          <p>{t("qrScanEn")}</p>
          <p>{t("qrScanAm")}</p>
          <p className="mt-2">{t("qrNoAppEn")}</p>
          <p>{t("qrNoAppAm")}</p>
        </div>
      </div>
    </div>
  );
}