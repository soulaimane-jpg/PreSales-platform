"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from "react";

const motionQuery = "(prefers-reduced-motion: reduce)";
const subscribe = (notify: () => void) => {
  const query = window.matchMedia(motionQuery);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
};

const ReducedMotionContext = createContext(false);

export const useLandingReducedMotion = () => useContext(ReducedMotionContext);

export default function LandingMotion({ children }: { children: ReactNode }) {
  const reduced = useSyncExternalStore(
    subscribe,
    () => window.matchMedia(motionQuery).matches,
    () => false,
  );
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (reduced || !root.current) return;
    const activeAnimations = new Set<Animation>();
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.intersectionRatio < 0.18) continue;
          entry.target.setAttribute("data-bs-entered", "");
          observer.unobserve(entry.target);
          const animation = entry.target.animate(
            [
              { opacity: 0.35, transform: "translateY(22px)" },
              { opacity: 1, transform: "none" },
            ],
            { duration: 720, easing: "cubic-bezier(.2,.65,.3,1)" },
          );
          activeAnimations.add(animation);
          animation.onfinish = () => {
            activeAnimations.delete(animation);
          };
        }
      },
      { threshold: 0.18 },
    );
    root.current
      .querySelectorAll("[data-bs-reveal]:not([data-bs-entered])")
      .forEach((element) => observer.observe(element));
    return () => {
      observer.disconnect();
      activeAnimations.forEach((animation) => animation.cancel());
    };
  }, [reduced]);

  return (
    <ReducedMotionContext.Provider value={reduced}>
      <div ref={root} className="bs-site">
        {children}
      </div>
    </ReducedMotionContext.Provider>
  );
}
