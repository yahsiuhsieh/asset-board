import type { Metadata } from "next";
import { getPropertyName } from "@/lib/real-estate";

export async function getPropertyPageMetadata(
  params: Promise<{ assetId: string }>,
  pageTitle: string
): Promise<Metadata> {
  const { assetId } = await params;
  const name = await getPropertyName(assetId);
  return { title: name ? `${pageTitle} — ${name}` : pageTitle };
}
