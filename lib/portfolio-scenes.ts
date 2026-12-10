import { access, readFile } from "node:fs/promises";
import path from "node:path";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { PROPERTY_PHOTO_BUCKET } from "@/lib/property-photos";
import type { RealEstateAsset } from "@/types/wealth";

export interface PortfolioScene {
  src: string;
  aspect: number;
  x: number;
  y: number;
  credit: string;
}

export function sceneFileBase(location: string) {
  if (!/^-?\d{1,3}\.\d{6},-?\d{1,3}\.\d{6}$/.test(location)) return null;
  return path.join(process.cwd(), "private", "portfolio-scenes", location);
}

type SceneFraming = Omit<PortfolioScene, "src">;

function readFraming(value: unknown): SceneFraming | null {
  if (!value || typeof value !== "object") return null;
  const { aspect, x, y, credit } = value as Record<string, unknown>;
  if (typeof aspect !== "number" || !Number.isFinite(aspect) || aspect <= 0 ||
      typeof x !== "number" || !(x >= 0 && x <= 1) ||
      typeof y !== "number" || !(y >= 0 && y <= 1) ||
      typeof credit !== "string" || !credit.trim()) return null;
  return { aspect, x, y, credit };
}

export async function getPortfolioScene(
  property: Pick<RealEstateAsset, "latitude" | "longitude" | "coverPhoto">,
  pendingSignedUrl?: Promise<string | null>
): Promise<PortfolioScene | null> {
  const cover = property.coverPhoto;
  if (cover && /^[^/]+\/aerial\/[^/]+\.webp$/.test(cover.storagePath)) {
    if (!pendingSignedUrl && !cover.signedUrl) return null;
    const [{ data }, src] = await Promise.all([
      createServerSupabaseClient().storage.from(PROPERTY_PHOTO_BUCKET).info(cover.storagePath),
      pendingSignedUrl ?? cover.signedUrl
    ]);
    const framing = readFraming(data?.metadata);
    return framing && src ? { ...framing, src } : null;
  }

  // Local design previews can supply a camera view before a cover is published.
  if (process.env.NODE_ENV === "production" || property.latitude == null || property.longitude == null) return null;
  const location = [property.latitude, property.longitude].map(value => value.toFixed(6)).join(",");
  const base = sceneFileBase(location);
  if (!base) return null;
  try {
    const [metadata] = await Promise.all([
      readFile(base + ".json", "utf8"),
      access(base + ".webp")
    ]);
    const framing = readFraming(JSON.parse(metadata));
    return framing ? { ...framing, src: "/api/property-scenes/" + location } : null;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.warn("AssetBoard could not load the local property image.");
    }
    return null;
  }
}
