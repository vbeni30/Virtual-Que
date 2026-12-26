"use client";

import { Suspense } from "react";

import { AdminChrome } from "@/components/admin/admin-chrome";
import type { OwnerBusinessOption } from "@/lib/admin";

export function AdminLayoutClient({
  businesses,
  children,
}: {
  businesses: OwnerBusinessOption[];
  children: React.ReactNode;
}) {
  return (
    <>
      <Suspense fallback={null}>
        <AdminChrome businesses={businesses} />
      </Suspense>
      {children}
    </>
  );
}