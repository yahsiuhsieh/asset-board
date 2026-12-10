"use client";

import { LoaderCircle } from "lucide-react";
import { useLinkStatus } from "next/link";
import type { ReactNode } from "react";

export function NavigationIcon({ children, size = 17 }: { children: ReactNode; size?: number }) {
  const { pending } = useLinkStatus();
  if (!pending) return children;
  return <span className="inline-flex items-center" data-pending="true" role="status" aria-label="Loading">
    <LoaderCircle size={size} aria-hidden="true" className="motion-safe:animate-spin"/>
  </span>;
}
