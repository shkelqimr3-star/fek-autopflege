"use client";
import { useEffect } from "react";

/** Progressive enhancement: content remains fully visible without JS or when motion is reduced. */
export function HomeMotion() {
  useEffect(() => {
    if (!("IntersectionObserver" in window) || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const elements = Array.from(document.querySelectorAll<HTMLElement>("#fek-public-home [data-home-reveal]"));
    const observer = new IntersectionObserver(entries => {
      entries.forEach(({target, isIntersecting}) => {
        if (isIntersecting) {
          target.classList.remove("fek-motion-pending");
          target.classList.add("fek-motion-visible");
          observer.unobserve(target);
        }
      });
    }, { rootMargin: "0px 0px -24px 0px", threshold: 0.06 });
    for (const element of elements) {
      if (element.getBoundingClientRect().top > window.innerHeight + 20) element.classList.add("fek-motion-pending");
      observer.observe(element);
    }
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const reset = () => {
      if (media.matches) {
        observer.disconnect();
        elements.forEach(el => el.classList.remove("fek-motion-pending", "fek-motion-visible"));
      }
    };
    media.addEventListener("change", reset);
    return () => {
      observer.disconnect();
      media.removeEventListener("change", reset);
      elements.forEach(el => el.classList.remove("fek-motion-pending", "fek-motion-visible"));
    };
  }, []);
  return null;
}
