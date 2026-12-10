import type { CSSProperties } from "react";
import type { PortfolioScene } from "@/lib/portfolio-scenes";
import s from "./value-marker.module.css";

const dollars = new Intl.NumberFormat("en-US", {
  style: "currency", currency: "USD", maximumFractionDigits: 0
});

export function PropertyValueMarker({ scene, value }: { scene: PortfolioScene; value: number }) {
  return <div className={s.anchor} style={{ "--x": scene.x, top: `${scene.y * 100}%` } as CSSProperties}>
    <span className={s.label}>{dollars.format(value)}</span>
    <span className={s.dot} />
  </div>;
}
