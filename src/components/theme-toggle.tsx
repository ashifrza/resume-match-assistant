"use client";

import * as Popover from "@radix-ui/react-popover";
import { flushSync } from "react-dom";
import { useTheme } from "next-themes";
import { Check, Monitor, Moon, Sun } from "lucide-react";

const options = [
  { value: "light", label: "Light", Icon: Sun },
  { value: "dark", label: "Dark", Icon: Moon },
  { value: "system", label: "System", Icon: Monitor },
] as const;

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  function changeTheme(value: string, trigger: HTMLElement) {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const transitionDocument = document as Document & {
      startViewTransition?: (update: () => void) => { ready: Promise<void> };
    };

    if (!reducedMotion && transitionDocument.startViewTransition) {
      const rect = trigger.getBoundingClientRect();
      const x = rect.left + rect.width / 2;
      const y = rect.top + rect.height / 2;
      document.documentElement.style.setProperty("--theme-reveal-x", `${x}px`);
      document.documentElement.style.setProperty("--theme-reveal-y", `${y}px`);
      const transition = transitionDocument.startViewTransition(() => {
        flushSync(() => setTheme(value));
      });
      void transition.ready.catch(() => undefined);
      return;
    }

    setTheme(value);
  }

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button className="theme-trigger glass-surface" type="button" aria-label={`Choose appearance, currently ${theme ?? "system"}`}>
          <span className="theme-trigger-icons" aria-hidden="true"><Sun /><Moon /></span>
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content className="theme-popover glass-surface" sideOffset={9} align="end" aria-label="Appearance">
          <p className="theme-popover-label">Appearance</p>
          <div className="theme-options" role="group" aria-label="Color theme">
            {options.map(({ value, label, Icon }) => (
              <button
                className="theme-option"
                type="button"
                key={value}
                aria-pressed={theme === value}
                onClick={(event) => changeTheme(value, event.currentTarget)}
              >
                <Icon aria-hidden="true" size={17} strokeWidth={1.8} />
                <span>{label}</span>
                {theme === value && <Check className="theme-option-check" aria-hidden="true" size={16} />}
              </button>
            ))}
          </div>
          <Popover.Arrow className="theme-popover-arrow" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
