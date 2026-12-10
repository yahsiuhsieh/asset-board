"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronRight, House, MapPin } from "lucide-react";
import { useState, type CSSProperties } from "react";
import type { PortfolioScene } from "@/lib/portfolio-scenes";
import type { RealEstateRentalStatus } from "@/types/wealth";
import { PropertyValueMarker } from "./PropertyValueMarker";
import { FinancialMetricLabel } from "./FinancialMetricLabel";
import { AddPropertyDialog } from "./AddPropertyDialog";
import { PortfolioYearSelect } from "./PortfolioYearSelect";
import { PageHeader } from "@/components/layout/PageHeader";
import pageStyles from "@/components/layout/page-header.module.css";
import s from "./portfolio.module.css";

interface PropertyRow {
  id: string;
  name: string;
  address: string;
  rentalStatus: RealEstateRentalStatus;
  scene: PortfolioScene | null;
  cover: string | null;
  value: number;
  flow: number;
  capRate: number | null;
  expenseRatio: number | null;
}

interface PortfolioTotals {
  portfolioValue: number;
  equity: number;
  mortgageBalance: number;
  cashFlow: number;
  monthlyRent: number;
  monthlyNOI: number;
  portfolioCapRate: number | null;
  rentCollected: number;
  collectionRate: number | null;
  pendingRentCount: number;
}

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });
const percent = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 1 });
function Rate({ value, label, reason }: { value: number | null; label: string; reason: string }) {
  if (value !== null) return percent.format(value);
  return <div className={s.missingRate}>
    <FinancialMetricLabel label={label} buttonText="—"><p>{reason}</p></FinancialMetricLabel>
  </div>;
}

function Cash({ amount }: { amount: number }) {
  const rounded = Math.sign(amount) * Math.round(Math.abs(amount));
  return <b className={rounded > 0 ? s.positive : rounded < 0 ? s.negative : undefined}>
    {rounded > 0 ? "+" : ""}{usd.format(rounded || 0)}
  </b>;
}

function Meter({ fraction }: { fraction: number }) {
  return <div className={s.meter} aria-hidden="true">
    <i style={{ width: percent.format(Math.max(0, Math.min(1, fraction))) }} />
  </div>;
}

function Scene({ property }: { property?: PropertyRow }) {
  const scene = property?.scene;
  const src = scene?.src ?? property?.cover;
  return <div className={s.scene} aria-hidden="true">
    {src ? <div className={scene ? s.camera : s.cover} style={scene ? { "--aspect": scene.aspect } as CSSProperties : undefined}>
      <Image src={src} alt="" fill unoptimized sizes="100vw" className={s.photo} />
      {scene && property && <PropertyValueMarker scene={scene} value={property.value} />}
    </div> : <House className={s.emptyScene} strokeWidth={0.8} />}
  </div>;
}

function Summary({ totals: t, count }: { totals: PortfolioTotals; count: number }) {
  return <aside className={s.summary} aria-label="Portfolio summary">
    <div className={s.sectionTitle}><h2>Portfolio summary</h2><span>{count} {count === 1 ? "property" : "properties"}</span></div>
    <div className={s.valueLabel}>Portfolio Value</div>
    <div className={s.portfolioValue}>{usd.format(t.portfolioValue)}</div>
    <Meter fraction={t.portfolioValue > 0 ? t.equity / t.portfolioValue : 0} />
    <dl className={s.lines}>
      <div><dt><i className={s.equityDot} />Equity</dt><dd>{usd.format(t.equity)}</dd></div>
      <div><dt><i className={s.debtDot} />Mortgage balance</dt><dd>{usd.format(t.mortgageBalance)}</dd></div>
      <div className={s.rule}><dt>Estimated monthly cash flow</dt><dd><Cash amount={t.cashFlow} /></dd></div>
    </dl>
  </aside>;
}

export function PortfolioWorkspace({ properties, totals, year, years }: {
  properties: PropertyRow[]; totals: PortfolioTotals; year: string; years: string[];
}) {
  const [selection, setSelection] = useState({ current: properties[0]?.id, previous: "" });
  const selected = properties.find(property => property.id === selection.current) ?? properties[0];
  const previous = properties.find(property => property.id === selection.previous);

  function preview(id: string) {
    setSelection(state => state.current === id ? state : { current: id, previous: state.current ?? "" });
  }

  const locality = selected?.address.split(",").slice(1).join(",").replace(/,?\s*\d{5}(?:-\d{4})?$/, "").trim();
  return <div className={pageStyles.frame}>
    <PageHeader title="Property portfolio" description={selected && <p aria-live="polite"><MapPin size={16} aria-hidden="true"/>
      <span>{[selected.name, locality || selected.address].filter(Boolean).join(" · ")}</span>
    </p>}/>
    <section className={s.hero}>
      <div className={s.viewport} style={{ aspectRatio: properties[0]?.scene?.aspect ?? 3.25 }}>
        {previous && <Scene key={previous.id} property={previous} />}
        <Scene key={selected?.id} property={selected} />
        {selected?.scene && <small className={s.credit}>{selected.scene.credit}</small>}
      </div>
      <Summary totals={totals} count={properties.length} />
    </section>
    <div className={s.bodyGrid}>
      <section className={`${s.panel} ${s.performancePanel}`}>
        <h2>Portfolio performance</h2>
        <p className={s.valueLabel}>Rent collected this month</p>
        <div className={s.rent}>{usd.format(totals.rentCollected)} <span>of {usd.format(totals.monthlyRent)} monthly rent</span></div>
        {totals.collectionRate !== null && <Meter fraction={totals.collectionRate} />}
        <div className={s.caption}><Rate value={totals.collectionRate} label="Rent collection rate" reason="Requires a monthly rent target."/> collected · {totals.pendingRentCount} pending</div>
        <dl className={s.lines}>
          <div className={s.rule}><dt>Estimated monthly NOI<small className={s.noiBasis}>Target rent less recorded operating expenses</small></dt><dd><Cash amount={totals.monthlyNOI} /></dd></div>
          <div><dt>Portfolio cap rate</dt><dd><Rate value={totals.portfolioCapRate} label="Portfolio cap rate" reason="Requires a valuation for each property."/></dd></div>
        </dl>
      </section>
      <section className={s.panel}>
        <div className={s.panelHeading}>
          <div className={s.sectionTitle}><h2>Properties</h2><span className={s.count}>{properties.length}</span></div>
          <PortfolioYearSelect year={year} years={years} />
        </div>
        {properties.length === 0 ? <p>No properties yet.</p> : <>
          <div className={s.columns} aria-hidden="true"><span>Property</span><span>Current value</span><span>YTD cash flow</span><span>Expense ratio<br/>of rent collected</span><span>Cap rate</span><span /></div>
          {properties.map(p => <article className={s.property} data-testid={`property-card-${p.id}`} key={p.id}
            onPointerEnter={event => { if (event.pointerType === "mouse") preview(p.id); }} onFocus={() => preview(p.id)}>
            <div className={s.propertyGrid}>
              <Link className={s.propertyName} aria-label={`View ${p.name} details`} href={{ pathname: `/real-estate/${p.id}`, query: { annualReportYear: year } }} data-testid={`property-detail-link-${p.id}`}>
                <span className={s.houseIcon}><House size={18} /></span><span><strong>{p.name}</strong><small>{p.rentalStatus === "vacant" ? "Vacant" : "Rented"}</small></span>
              </Link>
              <div className={s.cell}><small>Current Value</small>{usd.format(p.value)}</div>
              <div className={s.cell}><small>YTD Cash Flow</small><Cash amount={p.flow} /></div>
              <div className={s.cell}><small>Expense ratio of rent collected</small><Rate value={p.expenseRatio} label={p.name + " expense ratio"} reason="Requires rent collected during the selected report period."/></div>
              <div className={s.cell}><small>Cap Rate</small><Rate value={p.capRate} label={p.name + " cap rate"} reason="Requires a property valuation."/></div>
              <span className={s.chevron} aria-hidden="true"><ChevronRight size={17} /></span>
            </div>
          </article>)}
        </>}
        <AddPropertyDialog />
      </section>
    </div>
  </div>;
}
