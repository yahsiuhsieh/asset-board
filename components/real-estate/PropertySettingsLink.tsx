"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Settings } from "lucide-react";
import { usePropertySection } from "./PropertyPageNav";
import s from "./detail.module.css";
import { NavigationIcon } from "./NavigationIcon";

export function PropertySettingsLink({ assetId }: { assetId: string }) {
  const section = usePropertySection();
  const query = Object.fromEntries(useSearchParams());
  if (section !== "performance") query.from = section;
  return <Link aria-label="Property settings" title="Property settings" className={s.settings} href={{ pathname: "/real-estate/" + assetId + "/settings", query }}>
    <NavigationIcon size={18}><Settings size={18} aria-hidden="true"/></NavigationIcon>
  </Link>;
}
