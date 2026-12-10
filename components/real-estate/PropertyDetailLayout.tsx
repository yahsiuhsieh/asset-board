import { MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { getExternalMapUrl } from "@/lib/maps";
import { getCurrentMonth } from "@/lib/months";
import type { PortfolioScene } from "@/lib/portfolio-scenes";
import type { RealEstateAsset } from "@/types/wealth";
import { PropertyBreadcrumb, PropertyPageNav } from "./PropertyPageNav";
import { PropertySettingsLink } from "./PropertySettingsLink";
import { PropertyImage } from "./PropertyImage";
import s from "./detail.module.css";

export function PropertyDetailLayout({ property, scene, children }: {
  property: RealEstateAsset;
  scene: PortfolioScene | null;
  children: ReactNode;
}) {
  const coverPhoto = property.coverPhoto;
  const externalMapUrl = getExternalMapUrl(property.address);

  return (
    <div className={s.page} data-testid="property-detail-page">
      <PropertyBreadcrumb defaultYear={getCurrentMonth().slice(0, 4)}/>
      <section className={s.hero}>
        {scene ? <svg className={s.sceneImage} role="img" aria-label={`Aerial view of ${property.name}`}
          viewBox={`0 0 ${1000 * scene.aspect} 1000`} preserveAspectRatio="xMidYMid slice">
          <image href={scene.src} width={1000 * scene.aspect} height={1000}/>
          <circle cx={1000 * scene.aspect * scene.x} cy={1000 * scene.y} r={12} stroke="white" strokeWidth={4} fill="#487aae"/>
        </svg> : <PropertyImage alt={property.name} className={s.heroImage} priority src={coverPhoto?.signedUrl}/>}
        <div className={s.scrim}/>
        <div className={s.identity}><span className={s.badge}>{property.rentalStatus === "vacant" ? "Vacant" : "Rented"}</span>
          <h2>{property.name}</h2>
          <a href={externalMapUrl} rel="noreferrer" target="_blank"><MapPin size={16}/>{property.address} ↗</a>
        </div>
        {scene && <small className={s.credit}>{scene.credit}</small>}
        <PropertySettingsLink assetId={property.id}/>
      </section>
      <PropertyPageNav assetId={property.id}/>
      {children}
    </div>
  );
}
