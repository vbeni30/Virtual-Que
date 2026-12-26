import type { SelectHTMLAttributes } from "react";

export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      className={`h-[52px] w-full rounded-control border border-line bg-paper px-3 text-16 text-ink ${className}`}
      {...props}
    />
  );
}
