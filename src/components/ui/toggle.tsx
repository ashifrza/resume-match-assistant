import * as React from "react";
import { cn } from "@/lib/utils";

type ToggleProps = Omit<React.ComponentProps<"button">, "aria-pressed"> & {
  pressed: boolean;
  onPressedChange: (pressed: boolean) => void;
};

export function Toggle({ className, pressed, onPressedChange, type = "button", ...props }: ToggleProps) {
  return (
    <button
      type={type}
      aria-pressed={pressed}
      data-state={pressed ? "on" : "off"}
      onClick={() => onPressedChange(!pressed)}
      className={cn("inline-flex min-h-11 items-center justify-center rounded-md border border-border bg-surface-raised px-3 text-sm font-medium text-foreground transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/45 data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground", className)}
      {...props}
    />
  );
}
