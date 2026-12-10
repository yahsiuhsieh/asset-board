import { access, readFile } from "node:fs/promises";
import path from "node:path";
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

// Optional local camera views. Coordinates keep a view attached to its location
// when a property is renamed or the portfolio order changes.
export async function getPortfolioScene(property: Pick<RealEstateAsset, "latitude" | "longitude">): Promise<PortfolioScene | null> {
  if (property.latitude == null || property.longitude == null) return null;
  const location = [property.latitude, property.longitude].map(value => value.toFixed(6)).join(",");
  const base = sceneFileBase(location);
  if (!base) return null;
  try {
    const [metadata] = await Promise.all([
      readFile(base + ".json", "utf8"),
      access(base + ".webp")
    ]);
    const { aspect, x, y, credit } = JSON.parse(metadata);
    if (!(aspect > 0 && x >= 0 && x <= 1 && y >= 0 && y <= 1 && typeof credit === "string")) return null;
    return { src: "/api/property-scenes/" + location, aspect, x, y, credit };
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      console.warn("AssetBoard could not load the local property image.");
    }
    return null;
  }
}
