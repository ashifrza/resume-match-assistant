"use client";

import { useEffect } from "react";

export function LandingMotion() {
  useEffect(() => {
    const page = document.querySelector<HTMLElement>(".landing-page");
    const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!page || reduceMotion || !("IntersectionObserver" in window)) return;

    page.classList.add("landing-motion-ready");
    const frames: number[] = [];
    const workflowSteps = Array.from(page.querySelectorAll<HTMLElement>(".workflow-step"));
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;

        const element = entry.target as HTMLElement;
        element.classList.add("is-visible");

        if (element.matches(".sample-score")) {
          const score = element.querySelector<HTMLElement>("[data-score-value]");
          const target = Number(score?.dataset.scoreValue);
          if (!score || !Number.isFinite(target)) return;

          const start = performance.now();
          const duration = 820;
          const animateScore = (now: number) => {
            const progress = Math.min((now - start) / duration, 1);
            const eased = 1 - (1 - progress) ** 3;
            score.textContent = String(Math.round(target * eased));
            if (progress < 1) frames.push(requestAnimationFrame(animateScore));
          };
          frames.push(requestAnimationFrame(animateScore));
        }

        if (element.matches(".workflow-step")) {
          const currentIndex = workflowSteps.indexOf(element);
          workflowSteps.forEach((step, index) => {
            step.classList.toggle("is-current", index === currentIndex);
            step.classList.toggle("is-complete", index < currentIndex);
            if (index === currentIndex) step.setAttribute("aria-current", "step");
            else step.removeAttribute("aria-current");
          });
        }

        observer.unobserve(element);
      });
    }, { threshold: 0.28 });

    page.querySelectorAll<HTMLElement>(".landing-hero-copy, .sample-report, .sample-version, .sample-score, .workflow-step")
      .forEach((element) => observer.observe(element));

    return () => {
      observer.disconnect();
      frames.forEach(cancelAnimationFrame);
      page.classList.remove("landing-motion-ready");
    };
  }, []);

  return null;
}
