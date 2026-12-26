import type { ButtonHTMLAttributes } from "react";

export type ButtonVariant = "primary" | "secondary" | "danger";
export type ButtonWidth = "full" | "fit" | "square";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-wait text-paper",
  secondary: "border border-line bg-paper text-ink",
  danger: "bg-alert text-paper",
};

export function buttonClasses(variant: ButtonVariant = "primary", width: ButtonWidth = "full") {
  return [
    "inline-flex min-h-control items-center justify-center rounded-control text-16 font-medium disabled:opacity-50",
    width === "square" ? "w-[52px] px-0" : "px-4",
    width === "full" ? "w-full" : "",
    variants[variant],
  ].join(" ");
}

export function Button({
  variant = "primary",
  width = "full",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  width?: ButtonWidth;
}) {
  return (
    <button type={type} className={`${buttonClasses(variant, width)} ${className}`} {...props} />
  );
}
