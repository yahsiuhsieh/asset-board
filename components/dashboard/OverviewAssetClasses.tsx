"use client";

import { useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import type { AssetType } from "@/types/wealth";
import s from "./overview.module.css";

export interface OverviewClass {
  type: AssetType;
  label: string;
  value: string;
  share: number;
  description: string;
  panel: ReactNode;
}

export function OverviewAssetClasses({ groups }: { groups: OverviewClass[] }) {
  const [selection, setSelection] = useState<AssetType>("real-estate");
  const active = groups.find(group => group.type === selection) ?? groups[0];
  if (!active) return null;
  return <>
    {groups.length > 1 && <section className={s.allocation}>
      <div className={s.heading}><h2>Asset allocation</h2><span>Share of total assets</span></div>
      <div className={s.strip} aria-hidden="true">{groups.filter(group => group.share > 0).map(group =>
        <i key={group.type} data-asset={group.type} style={{ flexGrow: group.share }}/>)}</div>
      <div className={s.choices} role="group" aria-label="Select asset class">{groups.map(group =>
        <button type="button" key={group.type} data-asset={group.type} aria-pressed={active.type === group.type}
          aria-controls="overview-details" onClick={() => setSelection(group.type)}>
          <span className={s.choiceTitle}><i/>{group.label}{active.type === group.type && <Check size={15}/>}</span>
          <strong>{group.value}</strong><small>{group.share.toLocaleString("en-US", { style: "percent", maximumFractionDigits: 1 })} · {group.description}</small>
        </button>)}</div>
    </section>}
    <div id="overview-details"><div className={s.enter} key={active.type}>{active.panel}</div></div>
  </>;
}
