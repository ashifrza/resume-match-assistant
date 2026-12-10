"use client";

import { useEffect, useState, type ReactNode } from "react";

export function LandingNavigation({ children }: { children: ReactNode }) {
  const [condensed, setCondensed] = useState(false);

  useEffect(() => {
    let frame = 0;
    const update = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setCondensed(window.scrollY > 20));
    };

    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", update);
    };
  }, []);

  return (
    <header className={`landing-nav-shell${condensed ? " is-condensed" : ""}`}>
      <div className="landing-nav-inner page-container">{children}</div>
    </header>
  );
}
