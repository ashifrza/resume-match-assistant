import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

type ToastProps = ComponentProps<"div"> & {
  tone?: "neutral" | "success" | "warning" | "danger";
  live?: "polite" | "assertive";
};

const toneClasses = {
  neutral: "border-border text-foreground",
  success: "border-success/40 text-success",
  warning: "border-warning/40 text-warning",
  danger: "border-danger/40 text-danger",
};

export function Toast({ className, tone = "neutral", live = "polite", ...props }: ToastProps) {
  return <div role="status" aria-live={live} className={cn("glass-surface rounded-lg border px-4 py-3 text-sm shadow-glass", toneClasses[tone], className)} {...props} />;
}
