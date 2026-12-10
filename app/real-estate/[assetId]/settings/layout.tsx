import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PropertySettingsLayout } from "@/components/real-estate/PropertySettings";
import { getPropertySettings } from "@/lib/real-estate";
import { getPortfolioScene } from "@/lib/portfolio-scenes";

export const dynamic = "force-dynamic";

export default async function SettingsLayout({ params, children }: {
  params: Promise<{ assetId: string }>;
  children: ReactNode;
}) {
  const { assetId } = await params;
  const property = await getPropertySettings(assetId);
  if (!property) notFound();
  return <PropertySettingsLayout property={property} scene={await getPortfolioScene(property)}>
    {children}
  </PropertySettingsLayout>;
}
