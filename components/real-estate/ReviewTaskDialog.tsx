"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { X } from "lucide-react";
import s from "./detail.module.css";

export function ReviewTaskDialog({ label, title = label, icon, variant, deferContent = false, children }: {
  label: string;
  title?: string;
  icon: ReactNode;
  variant?: "primary" | "soft";
  deferContent?: boolean;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const [visited, setVisited] = useState(false);
  return <>
    <button type="button" className={s.taskButton} data-variant={variant} aria-haspopup="dialog"
      onClick={() => { if (deferContent) setVisited(true); ref.current?.showModal(); }}>{icon}{label}</button>
    <dialog className={s.taskDialog} ref={ref} aria-labelledby={titleId}
      onClick={event => { if (event.target === ref.current) ref.current?.close(); }}>
      <div className={s.dialogBody}>
        <header><h3 id={titleId}>{title}</h3>
          <button type="button" aria-label="Close dialog" onClick={() => ref.current?.close()}><X size={18}/></button>
        </header>
        {(!deferContent || visited) && children}
      </div>
    </dialog>
  </>;
}
