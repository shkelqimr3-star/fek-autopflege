"use client";
import { useEffect } from "react";

/** Progressive enhancement: animate only below-the-fold content, never hide focused content. */
export function HomeMotion() {
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!("IntersectionObserver" in window) || media.matches) return;
    const elements = Array.from(document.querySelectorAll<HTMLElement>("#fek-public-home [data-home-reveal]"));
    const reveal = (element: Element, animate: boolean) => {
      element.classList.remove("fek-motion-pending");
      if (animate) element.classList.add("fek-motion-visible");
      else element.classList.remove("fek-motion-visible");
      observer.unobserve(element);
    };
    const observer = new IntersectionObserver(entries => {
      entries.forEach(({target, isIntersecting}) => {
        if (isIntersecting) reveal(target, true);
      });
    }, { rootMargin: "0px 0px 24px 0px", threshold: 0 });
    for (const element of elements) {
      if (element.getBoundingClientRect().top > window.innerHeight + 40) {
        element.classList.add("fek-motion-pending");
        observer.observe(element);
      }
    }
    const onFocus = (event: FocusEvent) => {
      if (!(event.target instanceof Element)) return;
      const element = event.target.closest("[data-home-reveal]");
      if (element?.classList.contains("fek-motion-pending")) reveal(element, false);
    };
    const reset = () => {
      if (media.matches) {
        observer.disconnect();
        elements.forEach(el => el.classList.remove("fek-motion-pending", "fek-motion-visible"));
      }
    };
    document.addEventListener("focusin", onFocus);
    media.addEventListener("change", reset);
    return () => {
      observer.disconnect();
      document.removeEventListener("focusin", onFocus);
      media.removeEventListener("change", reset);
      elements.forEach(el => el.classList.remove("fek-motion-pending", "fek-motion-visible"));
    };
  }, []);
  return null;
}
