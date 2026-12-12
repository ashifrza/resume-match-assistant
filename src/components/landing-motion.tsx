"use client";

import { useEffect } from "react";
import "lenis/dist/lenis.css";

export function LandingMotion() {
  useEffect(() => {
    const page = document.querySelector<HTMLElement>(".landing-page");
    if (!page) return;

    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    let dispose: (() => void) | undefined;
    let active = true;

    const syncMotion = async () => {
      if (preference.matches) {
        dispose?.();
        dispose = undefined;
        return;
      }

      try {
        const { startLandingMotion } = await import("./landing-animations");
        if (active && !preference.matches && !dispose) {
          dispose = startLandingMotion(page);
        }
      } catch (error) {
        console.warn("Landing animations unavailable", error);
      }
    };

    void syncMotion();
    preference.addEventListener("change", syncMotion);
    return () => {
      active = false;
      preference.removeEventListener("change", syncMotion);
      dispose?.();
    };
  }, []);

  return null;
}
