import { notFound } from "next/navigation";
import type { ReactNode } from "react";
import { PropertyDetailLayout } from "@/components/real-estate/PropertyDetailLayout";
import { getPropertyDisplay } from "@/lib/real-estate";

export const dynamic = "force-dynamic";

export default async function DetailLayout({ params, children }: {
  params: Promise<{ assetId: string }>;
  children: ReactNode;
}) {
  const { assetId } = await params;
  const display = await getPropertyDisplay(assetId);
  if (!display) notFound();

  return <PropertyDetailLayout {...display}>{children}</PropertyDetailLayout>;
}
