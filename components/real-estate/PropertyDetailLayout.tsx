import Image from "next/image";
import { MapPin } from "lucide-react";
import type { ReactNode } from "react";
import { getExternalMapUrl } from "@/lib/maps";
import { getCurrentMonth } from "@/lib/months";
import type { PortfolioScene } from "@/lib/portfolio-scenes";
import type { RealEstateAsset } from "@/types/wealth";
import { PropertyBreadcrumb, PropertyPageNav, PropertyPageTitle } from "./PropertyPageNav";
import { PropertySettingsLink } from "./PropertySettingsLink";
import { PropertyValueMarker } from "./PropertyValueMarker";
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
        {scene ? <div className={s.aerial}>
          <div className={s.aerialFrame} style={{ top: `max(0px, calc(52px - ${scene.y * 100}%))` }}>
            <Image src={scene.src} alt={`Aerial view of ${property.name}`} fill priority unoptimized sizes="(max-width: 1280px) 100vw, 1280px"
              style={{ objectFit: "cover", objectPosition: `${scene.x * 100}% ${scene.y * 100}%` }} />
            <div className={s.scrim}/>
            <PropertyValueMarker scene={scene} value={property.currentMarketValue} />
          </div>
          <small className={s.credit}>{scene.credit}</small>
        </div> : <>
          <PropertyImage alt={property.name} className={s.heroImage} priority src={coverPhoto?.signedUrl}/>
          <div className={s.scrim}/>
        </>}
        <div className={s.identity}><span className={s.badge}>{property.rentalStatus === "vacant" ? "Vacant" : "Rented"}</span>
          <PropertyPageTitle name={property.name}/>
          <a href={externalMapUrl} rel="noreferrer" target="_blank"><MapPin size={16}/>{property.address} ↗</a>
        </div>
        <PropertySettingsLink assetId={property.id}/>
      </section>
      <PropertyPageNav assetId={property.id}/>
      {children}
    </div>
  );
}
