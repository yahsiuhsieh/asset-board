"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import s from "./detail.module.css";

const topInset = 16;

export function MonthlyReviewSidebar({ children, className, label, as: Element = "aside" }: {
  as?: "aside" | "section";
  children: ReactNode;
  className: string;
  label: string;
}) {
  const sidebar = useRef<HTMLElement>(null);
  const [fitsViewport, setFitsViewport] = useState(false);

  useEffect(() => {
    const card = sidebar.current;
    if (!card) return;

    const measure = () => {
      setFitsViewport(card.offsetHeight + 2 * topInset <= document.documentElement.clientHeight);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(card, { box: "border-box" });
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, []);

  return (
    <Element ref={sidebar} aria-label={label} className={`${s.stickySidebar} ${className}`}
      style={{ top: topInset }} data-fits-viewport={fitsViewport}>
      {children}
    </Element>
  );
}
