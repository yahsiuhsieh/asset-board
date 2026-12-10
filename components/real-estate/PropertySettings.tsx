"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { createContext, useContext, type ReactNode } from "react";
import { ArrowUpRight, SlidersHorizontal, Building2, ChartNoAxesCombined, ChevronLeft, ChevronRight, Image as PhotoIcon, Landmark, NotebookText, SquarePen } from "lucide-react";
import type { RealEstateAsset, RealEstateBankConnection } from "@/types/wealth";
import type { PortfolioScene } from "@/lib/portfolio-scenes";
import type { PropertyValuationUsageStatus } from "@/lib/valuations/property-valuation-usage";
import { PropertyImage } from "./PropertyImage";
import { getExternalMapUrl } from "@/lib/maps";
import { ReviewTaskDialog } from "./ReviewTaskDialog";
import s from "./settings.module.css";
import { NavigationIcon } from "./NavigationIcon";

const RealEstatePropertyForm = dynamic(() => import("@/components/dashboard/RealEstatePropertyForm").then(module => module.RealEstatePropertyForm));
const CoverPhotoUploadButton = dynamic(() => import("./CoverPhotoUploadButton").then(module => module.CoverPhotoUploadButton));
const PlaidConnectionManager = dynamic(() => import("./PlaidConnectionManager").then(module => module.PlaidConnectionManager));
const ValuationManager = dynamic(() => import("./ValuationManager").then(module => module.ValuationManager));
const PropertyLocationForm = dynamic(() => import("./PropertyLocationForm").then(module => module.PropertyLocationForm));
const PropertyMap = dynamic(() => import("./PropertyMap").then(module => module.PropertyMap));

const sections = [
  { id: "information", title: "Property information", icon: NotebookText },
  { id: "edit", title: "Edit property", icon: SquarePen },
  { id: "bank", title: "Bank connections", icon: Landmark },
  { id: "valuation", title: "Property valuation", icon: ChartNoAxesCombined },
  { id: "photo", title: "Cover photo", icon: PhotoIcon }
];
const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

interface SettingsData {
  property: RealEstateAsset & { bankConnections: RealEstateBankConnection[] };
  scene: PortfolioScene | null;
}
const Context = createContext<SettingsData | null>(null);

function PropertyPicture({ property, scene, thumbnail = false }: SettingsData & { thumbnail?: boolean }) {
  const src = scene?.src ?? property.coverPhoto?.signedUrl;
  return <div className={thumbnail ? s.thumb : s.picture}>
    {src ? <PropertyImage className={s.image} alt={thumbnail ? "" : property.name} src={src} unoptimized={Boolean(scene)}/> : <Building2 aria-label="No photo" size={28}/>}
    {scene && !thumbnail && <small>{scene.credit}</small>}
  </div>;
}

export function PropertySettingsLayout({ property, scene, children }: SettingsData & { children: ReactNode }) {
  const pathname = usePathname();
  const query = Object.fromEntries(useSearchParams());
  const root = "/real-estate/" + encodeURIComponent(property.id);
  const base = root + "/settings";
  const atIndex = pathname.replace(/\/$/, "") === base;
  const { from, ...backQuery } = query;
  const back = from === "monthly-review" || from === "financial-details" ? root + "/" + from : root;
  return <Context.Provider value={{ property, scene }}>
    <div className={s.page}>
      <Link className={s.back} href={{pathname: back, query: backQuery}}><ChevronLeft size={15}/>{property.name}</Link>
      <h1>Property settings<span className="sr-only"> — {property.name}</span></h1>
      <div className={s.grid} data-index={atIndex}>
        <aside className={s.rail}>
          <div className={s.identity}><PropertyPicture property={property} scene={scene} thumbnail/>
            <div><strong>{property.name}</strong><small>{property.address}</small></div></div>
          <nav aria-label="Property settings">{sections.map(({id, title, icon: Icon}) => {
            const href = base + "/" + id;
            const active = pathname === href || (atIndex && id === "information");
            return <Link aria-current={active ? "page" : undefined} key={id} href={{pathname:href,query}}>
              <NavigationIcon><Icon size={17}/></NavigationIcon>{title}<ChevronRight className={s.next} size={15}/>
            </Link>;
          })}</nav>
        </aside>
        <section className={s.work} key={pathname}>
          <Link href={{pathname:base,query}} className={s.mobileBack}><ChevronLeft size={15}/>Settings</Link>
          {children}
        </section>
      </div>
    </div>
  </Context.Provider>;
}

function RecordGroup({ title, rows }: { title: string; rows: [string, string | null][] }) {
  return <section><h3>{title}</h3><dl>{rows.map(([label,value]) =>
    <div key={label}><dt>{label}</dt><dd>{value || "Not set"}</dd></div>
  )}</dl></section>;
}

export function PropertySettingsPane({ panel, valuationUsage }: { panel: string; valuationUsage?: PropertyValuationUsageStatus }) {
  const data = useContext(Context);
  const query = Object.fromEntries(useSearchParams());
  if (!data) throw new Error("Property settings layout is required.");
  const { property, scene } = data;
  return <>
    <header className={s.heading}><h2>{sections.find(item => item.id === panel)?.title}</h2>
      {panel === "information" && <Link className={s.button} href={{pathname:"/real-estate/" + property.id + "/settings/edit",query}}>
        <SquarePen size={15}/>Edit details</Link>}</header>
    {panel === "information" && <>
      <PropertyPicture property={property} scene={scene}/>
      <div className={s.address}><strong>{property.name}</strong><span>{property.rentalStatus === "rented" ? "Rented" : "Vacant"}</span></div>
      <div className={s.records}>
        <RecordGroup title="Ownership" rows={[
          ["County",property.county],["Parcel number",property.parcelNumber],["Purchase date",property.purchasedAt],
          ["Purchase price",currency.format(property.purchasePrice)]
        ]}/>
        <RecordGroup title="Financing & tax basis" rows={[
          ["Mortgage balance",currency.format(property.remainingMortgageBalance)],["Monthly mortgage",currency.format(property.monthlyMortgage)],
          ["Building cost",currency.format(property.buildingCost)],["Land cost",currency.format(property.landCost)],["Total depreciation",currency.format(property.totalDepreciation)]
        ]}/>
      </div>
      <section className={s.location} aria-label="Property location">
        <div><h3>Property location</h3><p>{property.address}</p></div>
        <div className={s.locationActions}>
          <a href={getExternalMapUrl(property.address)} target="_blank" rel="noreferrer">Open in Google Maps <ArrowUpRight size={15}/></a>
          <ReviewTaskDialog label="Location settings" icon={<SlidersHorizontal size={16}/>} deferContent>
            <PropertyMap property={property}/>
            <PropertyLocationForm property={property}/>
          </ReviewTaskDialog>
        </div>
      </section>
    </>}
    {panel === "edit" && <RealEstatePropertyForm mode="edit" property={property}/>}
    {panel === "bank" && <div className={s.bank}><PlaidConnectionManager property={property}/></div>}
    {panel === "valuation" && valuationUsage && <>
      <div className={s.quote}>Current value<strong>{currency.format(property.currentMarketValue)}</strong></div>
      <ValuationManager property={property} usage={valuationUsage}/>
    </>}
    {panel === "photo" && <>
      <div className={s.cover}>{property.coverPhoto?.signedUrl
        ? <PropertyImage src={property.coverPhoto.signedUrl} className={s.image} alt={property.name + " cover photo"}/>
        : <div><PhotoIcon size={24}/><p>{property.coverPhoto ? "Cover photo unavailable" : "No cover photo yet"}</p></div>}</div>
      <div className={s.upload}><CoverPhotoUploadButton assetId={property.id} hasCoverPhoto={Boolean(property.coverPhoto)}/>
        <small>JPG, PNG, WebP or GIF</small></div>
    </>}
  </>;
}
