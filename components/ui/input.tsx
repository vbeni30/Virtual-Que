import type { InputHTMLAttributes } from "react";

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`h-[52px] w-full rounded-control border border-line bg-paper px-3 text-16 font-normal text-ink ${className}`}
      {...props}
    />
  );
}
