import { NextResponse } from "next/server";

import { pwaTheme } from "@/lib/design-tokens";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const sizeParam = searchParams.get("size");
  const size = sizeParam === "512" ? 512 : 192;
  const fontSize = Math.round(size * 0.28);
  const rectX = Math.round(size * 0.2);
  const rectY = Math.round(size * 0.22);
  const rectW = Math.round(size * 0.6);
  const rectH = Math.round(size * 0.56);
  const rectR = Math.round(size * 0.08);
  const textY = Math.round(size * 0.56);

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="${pwaTheme.backgroundColor}"/>
  <rect x="${rectX}" y="${rectY}" width="${rectW}" height="${rectH}" rx="${rectR}" fill="${pwaTheme.iconWait}"/>
  <text x="${size / 2}" y="${textY}" text-anchor="middle" fill="${pwaTheme.backgroundColor}" font-size="${fontSize}" font-family="system-ui, sans-serif" font-weight="600">Q</text>
</svg>`;

  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=86400",
    },
  });
}