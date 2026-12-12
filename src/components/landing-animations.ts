import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import { animate } from "motion/mini";

function animateHero(page: HTMLElement) {
  const hero = page.querySelector(".landing-hero");
  if (!hero) return;

  // Keep server-rendered content readable while the animation chunk loads.
  if (window.scrollY < 40) {
    gsap.timeline({ defaults: { duration: 0.3, ease: "power2.out", clearProps: "opacity,transform" } })
      .from(".landing-hero-copy > *", { y: 10, opacity: 0.65, stagger: 0.045 })
      .from(".sample-report", { y: 18, opacity: 0.6 }, 0.08)
      .from(".sample-version", { y: 12, opacity: 0.5 }, 0.22);
  }

  const score = hero.querySelector<HTMLElement>("[data-score-value]");
  const target = Number(score?.dataset.scoreValue);
  if (!score || !Number.isFinite(target) || score.getBoundingClientRect().bottom < 0) return;

  const counter = { value: 0 };
  gsap.to(counter, {
    value: target,
    duration: 0.85,
    ease: "power2.out",
    scrollTrigger: { trigger: score, start: "top 94%", once: true },
    onUpdate() {
      score.textContent = String(Math.round(counter.value));
      score.parentElement?.style.setProperty("--score", counter.value + "%");
    },
  });
  return () => {
    score.textContent = String(target);
    score.parentElement?.style.removeProperty("--score");
  };
}

function animateWorkflow(page: HTMLElement) {
  const track = page.querySelector<HTMLElement>(".workflow-track");
  const layout = page.querySelector<HTMLElement>(".workflow-layout");
  const list = page.querySelector<HTMLElement>(".workflow-steps");
  const steps = Array.from(page.querySelectorAll<HTMLElement>(".workflow-step"));
  if (!track || !layout || !list || !steps.length) return;

  const examples = layout.querySelectorAll(".workflow-example p");
  const media = gsap.matchMedia();
  media.add({ desktop: "(min-width: 1024px) and (min-height: 720px)", all: "all" }, (context) => {
    const pinned = context.conditions?.desktop;
    let current = -1;

    function updateStep({ progress }: ScrollTrigger) {
      const index = Math.min(steps.length - 1, Math.floor(progress * steps.length));
      if (index === current) return;
      steps[current]?.removeAttribute("aria-current");
      examples[current]?.classList.remove("is-current");
      steps[index].setAttribute("aria-current", "step");
      examples[index]?.classList.add("is-current");
      current = index;
    }

    const trigger = ScrollTrigger.create({
      trigger: pinned ? track : list,
      start: pinned ? () => "top " + getComputedStyle(layout).top : "top 62%",
      end: pinned ? () => "+=" + (track.offsetHeight - layout.offsetHeight) : "bottom 45%",
      onUpdate: updateStep,
      onRefresh: updateStep,
    });
    updateStep(trigger);
    return () => {
      steps[current]?.removeAttribute("aria-current");
      examples[current]?.classList.remove("is-current");
    };
  });
  return () => media.revert();
}

export function startLandingMotion(page: HTMLElement) {
  gsap.registerPlugin(ScrollTrigger);
  const lenis = new Lenis({ lerp: 0.14, anchors: true, stopInertiaOnNavigate: true });
  const tick = (seconds: number) => lenis.raf(seconds * 1000);
  gsap.ticker.add(tick);
  lenis.on("scroll", ScrollTrigger.update);

  const animations = gsap.context(() => {
    const resetScore = animateHero(page);
    const resetWorkflow = animateWorkflow(page);
    return () => {
      resetWorkflow?.();
      resetScore?.();
    };
  }, page);

  const onToggle = (event: Event) => {
    const item = event.target;
    if (!(item instanceof HTMLDetailsElement) || !item.open) return;
    const answer = item.querySelector("p");
    if (answer) animate(answer, { opacity: [0.4, 1], transform: ["translateY(-4px)", "translateY(0)"] }, { duration: 0.2, ease: "easeOut" });
  };
  page.addEventListener("toggle", onToggle, true);
  lenis.resize();

  return () => {
    page.removeEventListener("toggle", onToggle, true);
    gsap.ticker.remove(tick);
    lenis.destroy();
    animations.revert();
  };
}
