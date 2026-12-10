import { createServerSupabaseClient } from "@/lib/supabase/server";

export const PROPERTY_PHOTO_BUCKET = "property-photos";
const signedUrlLifetimeSeconds = 60 * 60;
const reuseForMs = 45 * 60 * 1000;
const maxCachedPhotos = 256;
const signedUrls = new Map<string, { url: string; reuseUntil: number }>();

export async function getSignedPropertyPhotoUrls(paths: string[]): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const missing = new Set<string>();
  const now = Date.now();
  for (const path of paths) {
    const cached = signedUrls.get(path);
    if (cached && cached.reuseUntil > now) result.set(path, cached.url);
    else missing.add(path);
  }
  if (!missing.size) return result;

  const storage = createServerSupabaseClient().storage.from(PROPERTY_PHOTO_BUCKET);
  const batch = [...missing];
  function remember(path: string, url: string) {
    result.set(path, url);
    signedUrls.delete(path);
    signedUrls.set(path, { url, reuseUntil: now + reuseForMs });
    if (signedUrls.size > maxCachedPhotos) {
      const oldest = signedUrls.keys().next().value;
      if (oldest) signedUrls.delete(oldest);
    }
  }

  if (batch.length > 1) {
    const { data, error } = await storage.createSignedUrls(batch, signedUrlLifetimeSeconds);
    if (!error) {
      for (const photo of data) {
        if (photo.path && photo.signedUrl) remember(photo.path, photo.signedUrl);
      }
      return result;
    }
  }

  await Promise.all(batch.map(async path => {
    const { data } = await storage.createSignedUrl(path, signedUrlLifetimeSeconds);
    if (data?.signedUrl) remember(path, data.signedUrl);
  }));
  return result;
}
